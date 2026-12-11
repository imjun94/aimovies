import "server-only";
import type { Platform, Post, TargetStatus } from "@/lib/types";
import { ApiError } from "./api";
import { optionalEnv, requireEnv } from "./env";

/**
 * Upload-Post API client (https://docs.upload-post.com).
 * One JSON request publishes a video URL to several platforms; status is polled per request or job.
 */

const baseUrl = () => (optionalEnv("UPLOAD_POST_BASE_URL") ?? "https://api.upload-post.com").replace(/\/+$/, "");
const authHeader = () => ({ Authorization: `Apikey ${requireEnv("UPLOAD_POST_API_KEY")}` });

/** Facebook Reels must be 3–90 s; longer videos go up as a regular Page video. */
const FACEBOOK_REELS_MAX_SEC = 90;

export interface SubmitInput {
  /** Our id for this request: sent as Idempotency-Key and request_id. */
  submissionId: string;
  postId: string;
  platforms: Platform[];
  videoUrl: string;
  durationSec: number | null;
  post: Pick<Post, "caption" | "captions" | "youtube" | "tiktok" | "scheduledAt">;
}

export interface SubmitResult {
  requestId: string | null;
  jobId: string | null;
}

function buildBody({ submissionId, postId, platforms, videoUrl, durationSec, post }: SubmitInput): Record<string, unknown> {
  const caption = (p: Platform) => post.captions[p] ?? post.caption;
  const body: Record<string, unknown> = {
    user: requireEnv("UPLOAD_POST_USER"),
    platform: platforms,
    video: videoUrl,
    // Fallback caption/title for every platform (required when posting to YouTube).
    title: post.caption,
    request_id: submissionId,
    external_id: postId,
    async_upload: true,
  };
  if (platforms.includes("tiktok")) {
    body.tiktok_title = caption("tiktok");
    if (post.tiktok?.privacyLevel) body.privacy_level = post.tiktok.privacyLevel;
  }
  if (platforms.includes("instagram")) {
    body.instagram_description = caption("instagram");
    body.media_type = "REELS";
  }
  if (platforms.includes("youtube") && post.youtube) {
    body.youtube_title = post.youtube.title;
    body.youtube_description = post.youtube.description || caption("youtube");
    body.privacyStatus = post.youtube.privacyStatus;
  }
  if (platforms.includes("facebook")) {
    body.facebook_description = caption("facebook");
    body.facebook_media_type = durationSec != null && durationSec > FACEBOOK_REELS_MAX_SEC ? "VIDEO" : "REELS";
    const pageId = optionalEnv("UPLOAD_POST_FACEBOOK_PAGE_ID");
    if (pageId) body.facebook_page_id = pageId;
  }
  if (post.scheduledAt) body.scheduled_date = new Date(post.scheduledAt).toISOString(); // UTC; no timezone field needed
  return body;
}

export async function submitToUploadPost(input: SubmitInput): Promise<SubmitResult> {
  const request = () =>
    fetch(`${baseUrl()}/api/upload`, {
      method: "POST",
      headers: { ...authHeader(), "Content-Type": "application/json", "Idempotency-Key": input.submissionId },
      body: JSON.stringify(buildBody(input)),
      signal: AbortSignal.timeout(60_000),
      cache: "no-store",
    });

  let res: Response;
  try {
    res = await request();
  } catch {
    // Same Idempotency-Key, so a retry can't create a duplicate post.
    try {
      res = await request();
    } catch {
      throw new ApiError(502, "Không kết nối được Upload-Post. Vui lòng thử lại.");
    }
  }

  const data = (await res.json().catch(() => ({}))) as { request_id?: string; job_id?: string; message?: string; error?: string };
  if (!res.ok) {
    throw new ApiError(res.status >= 500 ? 502 : 400, `Upload-Post: ${data.message ?? data.error ?? `HTTP ${res.status}`}`);
  }
  return {
    jobId: data.job_id ?? null,
    requestId: data.request_id ?? (data.job_id ? null : input.submissionId),
  };
}

export interface PlatformResult {
  status: TargetStatus;
  postUrl: string | null;
  error: string | null;
}

interface RawResult {
  platform?: string;
  /** Not always present: the status endpoint's results only carry `success` once a platform is done. */
  status?: string;
  /** true/false once the platform is done; null/absent while it runs. */
  success?: boolean | null;
  post_url?: string | null;
  url?: string | null;
  error?: string | null;
  error_message?: string | null;
  message?: string | null;
  skip_reason?: string | null;
  /** Upload-Post retried this platform itself; the outcome is that retry's, listed in `retries`. */
  retried_in?: { request_id?: string; success?: boolean | null; post_url?: string | null } | null;
}

interface RawRetry {
  request_id?: string;
  results?: RawResult[];
}

/** The platform's latest attempt: Upload-Post's own retry when it made one, else the original result. */
function latestAttempt(r: RawResult, retries: RawRetry[]): RawResult {
  if (!r.retried_in) return r;
  const retry = retries.find((rt) => rt.request_id === r.retried_in!.request_id)?.results?.find((x) => x.platform === r.platform);
  // The retry isn't listed yet: go by its summary (success null = still running).
  return { platform: r.platform, ...(retry ?? { success: r.retried_in.success ?? null, post_url: r.retried_in.post_url ?? null }) };
}

function mapResult(r: RawResult): PlatformResult {
  const postUrl = r.post_url ?? r.url ?? null;
  const error = r.error ?? r.error_message ?? null;
  switch (r.status ?? (r.success === true ? "completed" : r.success === false ? "failed" : undefined)) {
    case "completed":
      return r.success === false ? { status: "failed", postUrl: null, error: error ?? r.message ?? "Thất bại" } : { status: "published", postUrl, error: null };
    case "failed":
      return { status: "failed", postUrl: null, error: error ?? r.message ?? "Thất bại" };
    case "skipped":
      return { status: "failed", postUrl: null, error: r.skip_reason === "profile_platform_not_configured" ? "Tài khoản này chưa được kết nối trong Upload-Post." : (r.skip_reason ?? "Đã bỏ qua") };
    case "queued":
    case "pending":
      return { status: "pending", postUrl: null, error: null };
    default: // processing, in_progress, retryable
      if (r.success === true && postUrl) return { status: "published", postUrl, error: null };
      return { status: "processing", postUrl: null, error: null };
  }
}

/**
 * Per-platform results for one submission, or null when Upload-Post has nothing yet
 * (e.g. a scheduled job before its publish time).
 */
export async function fetchSubmissionStatus(ref: { requestId: string | null; jobId: string | null }): Promise<{
  overall: string | null;
  results: Partial<Record<Platform, PlatformResult>>;
  message: string | null;
} | null> {
  const query = ref.requestId ? `request_id=${encodeURIComponent(ref.requestId)}` : `job_id=${encodeURIComponent(ref.jobId!)}`;
  const res = await fetch(`${baseUrl()}/api/uploadposts/status?${query}`, { headers: authHeader(), cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(502, `Kiểm tra trạng thái Upload-Post thất bại (HTTP ${res.status}).`);

  const data = (await res.json()) as { status?: string; results?: RawResult[] | Record<string, RawResult>; retries?: RawRetry[]; message?: string };
  // The status endpoint returns an array; the synchronous upload response uses an object keyed by platform.
  const raw: RawResult[] = Array.isArray(data.results)
    ? data.results
    : Object.entries(data.results ?? {}).map(([platform, r]) => ({ ...r, platform, status: r.status ?? (r.success ? "completed" : "failed") }));

  const results: Partial<Record<Platform, PlatformResult>> = {};
  for (const r of raw) if (r.platform) results[r.platform as Platform] = mapResult(latestAttempt(r, data.retries ?? []));
  return { overall: data.status ?? null, results, message: data.message ?? null };
}
