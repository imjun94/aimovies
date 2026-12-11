import "server-only";
import type { SessionUser } from "@/lib/auth/session";
import type { CreatePostInput } from "@/lib/schemas";
import { deriveOverallStatus, failedPlatforms, isOpenTarget, OPEN_POST_STATUSES, PLATFORM_LABELS } from "@/lib/status";
import type { AppConfig, Post, PostDetail, PostTarget, Submission, Video } from "@/lib/types";
import { PLATFORMS } from "@/lib/types";
import { recordAction } from "./activity";
import { ApiError } from "./api";
import { APP_TIMEZONE, requireEnv } from "./env";
import { fromSnapshot, nowIso, postsCol, videosCol } from "./firestore";
import { deleteObject, hasPublicDomain, MAX_PRESIGN_SECONDS, presignDownload, publicObjectUrl } from "./r2";
import { getSettings } from "./settings";
import { fetchSubmissionStatus, submitToUploadPost } from "./upload-post";
import { getVideo, getVideoOrThrow, recordPostCreated } from "./videos";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Give up on a platform that hasn't resolved this long after publishing started (§10, step 6). */
const STATUS_TIMEOUT_MS = 2 * DAY_MS;
/** Temporary files are kept this long after a failure so failed platforms can be retried. */
const TEMP_RETRY_WINDOW_MS = 7 * DAY_MS;
/** Upload-Post must still be able to download the video this long after the publish time. */
const LINK_GRACE_SECONDS = DAY_MS / 1000;

/** Without a public R2 domain the link is presigned, and presigned links last at most 7 days. */
const maxScheduleDays = () => (hasPublicDomain() ? 365 : Math.floor((MAX_PRESIGN_SECONDS - LINK_GRACE_SECONDS) / 86400));

export async function getAppConfig(): Promise<AppConfig> {
  return {
    uploadPostUser: requireEnv("UPLOAD_POST_USER"),
    timezone: APP_TIMEZONE,
    defaultPlatforms: [...PLATFORMS],
    maxScheduleDays: maxScheduleDays(),
    maxUploadBytes: (await getSettings()).maxUploadBytes,
  };
}

/** A link Upload-Post can download the video from, valid until (at least) the publish time + grace. */
async function videoLinkFor(video: Video, scheduledAt: Date | null): Promise<string> {
  if (!scheduledAt) return presignDownload(video.r2Key, LINK_GRACE_SECONDS);
  const publicUrl = publicObjectUrl(video.r2Key);
  if (publicUrl) return publicUrl;
  return presignDownload(video.r2Key, (scheduledAt.getTime() - Date.now()) / 1000 + LINK_GRACE_SECONDS);
}

function assertScheduleAllowed(scheduledAt: Date | null) {
  if (!scheduledAt) return;
  if (scheduledAt.getTime() < Date.now() + 60_000) throw new ApiError(400, "Thời gian lên lịch phải sau thời điểm hiện tại ít nhất một phút.");
  const days = maxScheduleDays();
  if (scheduledAt.getTime() > Date.now() + days * DAY_MS) {
    throw new ApiError(400, `Chỉ lên lịch được tối đa ${days} ngày tới.`);
  }
}

const target = (status: PostTarget["status"], submissionId: string | null, error: string | null = null): PostTarget => ({
  status,
  postUrl: null,
  error,
  submissionId,
  updatedAt: nowIso(),
});

export async function getPost(id: string): Promise<Post> {
  const snap = await postsCol().doc(id).get();
  if (!snap.exists) throw new ApiError(404, "Không tìm thấy bài đăng.");
  return fromSnapshot<Post>(snap);
}

export async function getPostDetail(id: string): Promise<PostDetail> {
  const post = await getPost(id);
  const video = await getVideo(post.videoId);
  return { post, video, canRetry: !!video && video.status === "ready" && !video.fileDeleted };
}

/**
 * Removes a post from the app's history (super admins). Posts still publishing or scheduled are
 * kept: Upload-Post would publish them anyway. Keeps the video's post count right, and drops a
 * removed video's doc once no post refers to it any more.
 */
export async function deletePost(id: string): Promise<void> {
  const post = await getPost(id);
  if (OPEN_POST_STATUSES.includes(post.status)) throw new ApiError(409, "Bài đăng đang lên lịch hoặc đang đăng nên chưa xoá được. Hãy đợi hoàn tất.");
  await postsCol().doc(id).delete();

  const videoRef = videosCol().doc(post.videoId);
  const video = await videoRef.get();
  if (!video.exists) return;
  const remaining = (await postsCol().where("videoId", "==", post.videoId).count().get()).data().count;
  if (remaining === 0 && video.get("retention") === "deleted") await videoRef.delete();
  else await videoRef.update({ postCount: remaining, updatedAt: new Date() });
}

export async function listPosts(filter: { videoId?: string } = {}): Promise<Post[]> {
  const query = filter.videoId ? postsCol().where("videoId", "==", filter.videoId) : postsCol().orderBy("createdAt", "desc").limit(200);
  const snap = await query.get();
  return snap.docs.map((d) => fromSnapshot<Post>(d)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Creates the post and submits it to Upload-Post in one request (architecture §6.4). */
export async function createPost(user: SessionUser, input: CreatePostInput): Promise<Post> {
  const video = await getVideoOrThrow(input.videoId);
  if (video.status !== "ready" || video.fileDeleted) throw new ApiError(409, "Video này không dùng để đăng được.");
  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
  assertScheduleAllowed(scheduledAt);
  const videoUrl = await videoLinkFor(video, scheduledAt);

  const ref = postsCol().doc();
  const submissionId = ref.id;
  const targets: Post["targets"] = {};
  for (const p of input.platforms) targets[p] = target("pending", submissionId);
  const now = new Date();
  await ref.set({
    videoId: video.id,
    videoTitle: video.title,
    platforms: input.platforms,
    caption: input.caption,
    captions: input.captions,
    youtube: input.platforms.includes("youtube") ? input.youtube : null,
    tiktok: input.platforms.includes("tiktok") ? input.tiktok : null,
    scheduledAt,
    timezone: APP_TIMEZONE,
    status: "submitting",
    error: null,
    submissions: [],
    targets,
    lastCheckedAt: null,
    createdBy: user.uid,
    createdByName: user.displayName,
    createdAt: now,
    updatedAt: now,
  });
  await recordPostCreated(video, input.saveToLibrary);

  const post = fromSnapshot<Post>(await ref.get());
  try {
    const result = await submitToUploadPost({ submissionId, postId: ref.id, platforms: input.platforms, videoUrl, durationSec: video.durationSec, post });
    const submission: Submission = { id: submissionId, ...result, platforms: input.platforms, submittedAt: nowIso() };
    await ref.update({ status: scheduledAt ? "scheduled" : "submitted", submissions: [submission], updatedAt: new Date() });
    const where = input.platforms.map((p) => PLATFORM_LABELS[p]).join(", ");
    const text = scheduledAt ? `vừa lên lịch đăng “${video.title}” lên ${where}` : `vừa đăng “${video.title}” lên ${where}`;
    await recordAction(user, "post_created", text, `/posts/${ref.id}`);
  } catch (err) {
    const message = err instanceof ApiError ? err.message : "Gửi tới Upload-Post thất bại.";
    if (!(err instanceof ApiError)) console.error(err);
    const failed: Post["targets"] = {};
    for (const p of input.platforms) failed[p] = target("failed", null, message);
    await ref.update({ status: "failed", error: message, targets: failed, updatedAt: new Date() });
  }
  return getPost(ref.id);
}

/** Polls Upload-Post for every platform still open on this post and stores the results (architecture §6.5). */
export async function syncPost(id: string): Promise<Post> {
  const post = await getPost(id);
  if (!OPEN_POST_STATUSES.includes(post.status) || post.status === "submitting") return post;

  const targets = { ...post.targets };
  for (const submission of post.submissions) {
    const open = submission.platforms.filter((p) => targets[p]?.submissionId === submission.id && isOpenTarget(targets[p]));
    if (open.length === 0 || (!submission.requestId && !submission.jobId)) continue;

    const status = await fetchSubmissionStatus(submission);
    if (status) {
      for (const p of open) {
        const result = status.results[p];
        if (result) {
          if (result.status !== targets[p]!.status || result.postUrl !== targets[p]!.postUrl) targets[p] = { ...result, submissionId: submission.id, updatedAt: nowIso() };
        } else if (status.overall === "failed") {
          targets[p] = target("failed", submission.id, status.message ?? "Upload-Post báo việc tải lên thất bại.");
        }
      }
    }

    // Stop waiting on platforms that never resolved.
    const startedAt = Math.max(Date.parse(submission.submittedAt), post.scheduledAt ? Date.parse(post.scheduledAt) : 0);
    if (Date.now() - startedAt > STATUS_TIMEOUT_MS) {
      for (const p of open) if (isOpenTarget(targets[p])) targets[p] = target("failed", submission.id, "Quá thời gian chờ: Upload-Post không trả kết quả sau 48 giờ.");
    }
  }

  const status = deriveOverallStatus({ targets, scheduledAt: post.scheduledAt });
  await postsCol().doc(id).update({ targets, status, lastCheckedAt: new Date(), updatedAt: new Date() });
  if (!OPEN_POST_STATUSES.includes(status)) await cleanupTemporaryVideo(post.videoId);
  return getPost(id);
}

/** Syncs open posts not checked in the last `staleAfterMs` (browser polling and cron). */
export async function syncOpenPosts({ staleAfterMs, limit }: { staleAfterMs: number; limit: number }): Promise<number> {
  const snap = await postsCol().where("status", "in", ["submitted", "scheduled"]).get();
  const due = snap.docs
    .map((d) => fromSnapshot<Post>(d))
    .filter((p) => !p.lastCheckedAt || Date.now() - Date.parse(p.lastCheckedAt) > staleAfterMs)
    // Nothing to learn about a scheduled post before its publish time.
    .filter((p) => !p.scheduledAt || Date.parse(p.scheduledAt) <= Date.now())
    .slice(0, limit);
  for (const p of due) {
    try {
      await syncPost(p.id);
    } catch (err) {
      console.error(`sync failed for post ${p.id}`, err);
    }
  }
  return due.length;
}

/** Re-submits only the failed platforms, publishing now (architecture §6.6). */
export async function retryPost(id: string): Promise<Post> {
  const post = await getPost(id);
  const platforms = failedPlatforms(post);
  if (platforms.length === 0) throw new ApiError(400, "Không có gì để thử lại.");
  const video = await getVideoOrThrow(post.videoId);
  if (video.status !== "ready" || video.fileDeleted) throw new ApiError(409, "File video đã bị xoá, nên không thể thử lại bài đăng này.");

  // Reuse the post id if no request was ever confirmed: Upload-Post's idempotency then prevents a duplicate.
  const submissionId = post.submissions.length === 0 ? post.id : `${post.id}-r${post.submissions.length}`;
  const ref = postsCol().doc(id);
  const targets = { ...post.targets };
  for (const p of platforms) targets[p] = target("pending", submissionId);
  await ref.update({ targets, status: "submitting", error: null, updatedAt: new Date() });

  try {
    const result = await submitToUploadPost({
      submissionId,
      postId: post.id,
      platforms,
      videoUrl: await videoLinkFor(video, null),
      durationSec: video.durationSec,
      post: { ...post, scheduledAt: null },
    });
    const submission: Submission = { id: submissionId, ...result, platforms, submittedAt: nowIso() };
    await ref.update({ submissions: [...post.submissions, submission], status: deriveOverallStatus({ targets, scheduledAt: null }), updatedAt: new Date() });
  } catch (err) {
    const message = err instanceof ApiError ? err.message : "Gửi tới Upload-Post thất bại.";
    if (!(err instanceof ApiError)) console.error(err);
    for (const p of platforms) targets[p] = target("failed", null, message);
    await ref.update({ targets, status: deriveOverallStatus({ targets, scheduledAt: null }), error: message, updatedAt: new Date() });
  }
  return getPost(id);
}

/**
 * Deletes a temporary ("don't save") video's file once nothing needs it:
 * right away when every post using it published, or after the retry window when some failed.
 */
export async function cleanupTemporaryVideo(videoId: string): Promise<boolean> {
  const video = await getVideo(videoId);
  if (!video || video.retention !== "temporary" || video.fileDeleted) return false;
  const posts = await listPosts({ videoId });
  if (posts.some((p) => OPEN_POST_STATUSES.includes(p.status))) return false;

  const allPublished = posts.every((p) => p.status === "published");
  const lastActivity = Math.max(...posts.map((p) => Date.parse(p.updatedAt)), Date.parse(video.updatedAt));
  if (!allPublished && Date.now() - lastActivity < TEMP_RETRY_WINDOW_MS) return false;

  await deleteObject(video.r2Key);
  await videosCol().doc(videoId).update({ fileDeleted: true, updatedAt: new Date() });
  return true;
}

export async function cleanupTemporaryVideos(): Promise<number> {
  const snap = await videosCol().where("retention", "==", "temporary").get();
  let deleted = 0;
  for (const doc of snap.docs) if (!doc.get("fileDeleted") && (await cleanupTemporaryVideo(doc.id))) deleted++;
  return deleted;
}
