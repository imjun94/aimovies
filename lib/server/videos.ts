import "server-only";
import { FieldValue, type DocumentSnapshot } from "firebase-admin/firestore";
import type { SessionUser } from "@/lib/auth/session";
import { formatVideoTitle } from "@/lib/format";
import { OPEN_POST_STATUSES } from "@/lib/status";
import type { ImportDriveInput, UploadUrlInput, VideoDetails } from "@/lib/schemas";
import type { Post, Video, VideoRetention } from "@/lib/types";
import { ApiError } from "./api";
import { getDriveFileMeta, openDriveFileStream } from "./drive";
import { fromSnapshot, postsCol, videosCol } from "./firestore";
import { driveAccessToken, userDrive } from "./google-drive-link";
import { copyObject, deleteObject, headObject, presignDownload, presignUpload, uploadStream, videoObjectKey } from "./r2";
import { assertUploadSize } from "./settings";

const STALE_MS = 24 * 60 * 60 * 1000;

/**
 * Firestore → Video. Videos created before name/episode existed are read with the old title
 * as their name and no episode, until someone edits them on the video page.
 */
function toVideo(snap: DocumentSnapshot): Video {
  const video = fromSnapshot<Video>(snap);
  return { ...video, name: video.name ?? video.title, episode: video.episode ?? "" };
}

export async function getVideo(id: string): Promise<Video | null> {
  const snap = await videosCol().doc(id).get();
  return snap.exists ? toVideo(snap) : null;
}

export async function getVideoOrThrow(id: string): Promise<Video> {
  const video = await getVideo(id);
  if (!video) throw new ApiError(404, "Video not found.");
  return video;
}

export async function listLibraryVideos(): Promise<Video[]> {
  // Single-field filter + in-memory sort: no composite index to deploy.
  const snap = await videosCol().where("retention", "==", "library").get();
  return snap.docs.map(toVideo).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function newVideoDoc(user: SessionUser, fields: VideoDetails & { id: string; source: Video["source"]; driveFileId: string | null; sizeBytes: number; durationSec: number | null; status: Video["status"]; retention: VideoRetention }) {
  const now = new Date();
  return {
    name: fields.name,
    episode: fields.episode,
    title: formatVideoTitle(fields.name, fields.episode),
    tags: [],
    source: fields.source,
    driveFileId: fields.driveFileId,
    r2Key: videoObjectKey(fields),
    contentType: "video/mp4",
    sizeBytes: fields.sizeBytes,
    durationSec: fields.durationSec,
    status: fields.status,
    error: null,
    retention: fields.retention,
    fileDeleted: false,
    postCount: 0,
    lastPostedAt: null,
    createdBy: user.uid,
    createdByName: user.displayName,
    createdAt: now,
    updatedAt: now,
  };
}

/** Step 1 of a browser upload (architecture §6.2): create the doc and a presigned PUT URL. */
export async function createUpload(user: SessionUser, input: UploadUrlInput): Promise<{ video: Video; uploadUrl: string }> {
  await assertUploadSize(input.sizeBytes, input.fileName);
  const ref = videosCol().doc();
  await ref.set(
    newVideoDoc(user, {
      id: ref.id,
      name: input.name,
      episode: input.episode,
      source: "upload",
      driveFileId: null,
      sizeBytes: input.sizeBytes,
      durationSec: input.durationSec,
      status: "uploading",
      retention: input.saveToLibrary ? "library" : "pending",
    }),
  );
  const video = toVideo(await ref.get());
  return { video, uploadUrl: await presignUpload(video.r2Key, input.contentType) };
}

/** Step 2: check the object really landed in R2, then mark the video ready. */
export async function completeUpload(id: string): Promise<Video> {
  const video = await getVideoOrThrow(id);
  if (video.status === "ready") return video;
  if (video.status !== "uploading") throw new ApiError(409, "This upload can't be completed.");

  const head = await headObject(video.r2Key);
  const ref = videosCol().doc(id);
  if (!head) {
    await ref.update({ status: "failed", error: "The upload didn't finish. Try again.", updatedAt: new Date() });
    throw new ApiError(400, "The upload didn't finish. Try again.");
  }
  try {
    await assertUploadSize(head.sizeBytes);
  } catch (err) {
    await deleteObject(video.r2Key);
    await ref.update({ status: "failed", error: (err as Error).message, updatedAt: new Date() });
    throw err;
  }
  await ref.update({ status: "ready", sizeBytes: head.sizeBytes, error: null, updatedAt: new Date() });
  return toVideo(await ref.get());
}

/** Streams one picked Drive file into R2 (architecture §6.3), using the user's linked Drive. */
export async function importFromDrive(user: SessionUser, input: ImportDriveInput): Promise<Video> {
  const { accessToken } = await driveAccessToken(userDrive(user.uid));
  const meta = await getDriveFileMeta(input.fileId, accessToken);
  if (meta.mimeType !== "video/mp4") throw new ApiError(400, `“${meta.name}” isn't an MP4 video. Only MP4 (H.264 + AAC) is supported.`);
  await assertUploadSize(meta.sizeBytes, meta.name);

  const ref = videosCol().doc();
  await ref.set(
    newVideoDoc(user, {
      id: ref.id,
      name: input.name,
      episode: input.episode,
      source: "drive",
      driveFileId: meta.id,
      sizeBytes: meta.sizeBytes,
      durationSec: meta.durationSec,
      status: "importing",
      retention: input.saveToLibrary ? "library" : "pending",
    }),
  );

  const r2Key = (await ref.get()).get("r2Key") as string;
  try {
    await uploadStream(r2Key, await openDriveFileStream(meta.id, accessToken), "video/mp4");
  } catch (err) {
    const message = err instanceof ApiError ? err.message : "Copying the file from Google Drive failed.";
    await ref.update({ status: "failed", error: message, updatedAt: new Date() });
    if (!(err instanceof ApiError)) console.error(err);
    throw new ApiError(err instanceof ApiError ? err.status : 502, message);
  }
  await ref.update({ status: "ready", updatedAt: new Date() });
  return toVideo(await ref.get());
}

async function hasOpenPosts(videoId: string): Promise<boolean> {
  const posts = await postsCol().where("videoId", "==", videoId).get();
  return posts.docs.some((d) => OPEN_POST_STATUSES.includes(d.get("status") as Post["status"]));
}

/**
 * Edits name, episode and tags. A new name or episode moves the file to its new path
 * (videos/<name>/<episode>-<id>.mp4): copy, point the doc at it, then delete the old object.
 */
export async function updateVideo(id: string, patch: VideoDetails & { tags: string[] }): Promise<Video> {
  const video = await getVideoOrThrow(id);
  const ref = videosCol().doc(id);
  const r2Key = videoObjectKey({ id, ...patch });
  const pathChanges = r2Key !== video.r2Key && !video.fileDeleted;

  if (pathChanges) {
    // The browser/Drive transfer is writing to the current path right now.
    if (video.status === "uploading" || video.status === "importing") throw new ApiError(409, "Wait for the upload to finish before renaming this video.");
    // Scheduled and publishing posts hold a link to the current path.
    if (await hasOpenPosts(id)) throw new ApiError(409, "This video has posts that are still scheduled or publishing. Rename it after they finish.");
    if (video.status === "ready") await copyObject(video.r2Key, r2Key);
  }
  await ref.update({
    name: patch.name,
    episode: patch.episode,
    title: formatVideoTitle(patch.name, patch.episode),
    tags: [...new Set(patch.tags)],
    ...(pathChanges && { r2Key }),
    updatedAt: new Date(),
  });
  // Deleting a missing key is a no-op, so this also clears any partial object of a failed upload.
  if (pathChanges) await deleteObject(video.r2Key);
  return toVideo(await ref.get());
}

/** Removes a Library video's file. The doc stays if posts reference it, so post history keeps its title. */
export async function removeFromLibrary(id: string): Promise<void> {
  const video = await getVideoOrThrow(id);
  if (await hasOpenPosts(id)) throw new ApiError(409, "This video has posts that are still scheduled or publishing. Try again after they finish.");
  const posts = await postsCol().where("videoId", "==", id).limit(1).get();
  if (!video.fileDeleted) await deleteObject(video.r2Key);
  if (posts.empty) await videosCol().doc(id).delete();
  else await videosCol().doc(id).update({ retention: "deleted", fileDeleted: true, updatedAt: new Date() });
}

export async function getPlayUrl(id: string): Promise<string> {
  const video = await getVideoOrThrow(id);
  if (video.status !== "ready" || video.fileDeleted) throw new ApiError(409, "This video file isn't available.");
  return presignDownload(video.r2Key, 60 * 60);
}

/** Called when a post is created from this video. */
export async function recordPostCreated(video: Video, saveToLibrary: boolean): Promise<void> {
  const retention: VideoRetention = video.retention === "library" || saveToLibrary ? "library" : "temporary";
  await videosCol().doc(video.id).update({ retention, postCount: FieldValue.increment(1), lastPostedAt: new Date(), updatedAt: new Date() });
}

/** Cron: drop composer uploads that were never posted, and fail transfers that never finished. */
export async function sweepStaleVideos(): Promise<{ removed: number; failed: number }> {
  const cutoff = Date.now() - STALE_MS;
  let removed = 0;
  let failed = 0;

  const pending = await videosCol().where("retention", "==", "pending").get();
  for (const doc of pending.docs) {
    const video = toVideo(doc);
    if (Date.parse(video.createdAt) > cutoff) continue;
    if (!video.fileDeleted) await deleteObject(video.r2Key);
    await doc.ref.delete();
    removed++;
  }

  const inFlight = await videosCol().where("status", "in", ["uploading", "importing"]).get();
  for (const doc of inFlight.docs) {
    if (Date.parse(toVideo(doc).updatedAt) > cutoff) continue;
    await doc.ref.update({ status: "failed", error: "The transfer didn't finish within 24 hours.", updatedAt: new Date() });
    failed++;
  }
  return { removed, failed };
}
