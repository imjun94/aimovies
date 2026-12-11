// Shared client/server types. Timestamps are ISO strings (Firestore Timestamps are converted on the server).

export const PLATFORMS = ["tiktok", "instagram", "youtube", "facebook"] as const;
export type Platform = (typeof PLATFORMS)[number];

export type VideoSource = "upload" | "drive";
export type VideoStatus = "uploading" | "importing" | "ready" | "failed";

/**
 * What happens to the file in R2:
 * - pending:   uploaded from the composer, decided when the post is created (swept after 24 h if never posted)
 * - library:   kept and listed in the Library
 * - temporary: used for a post only, deleted once its posts are done
 * - deleted:   removed from the Library (doc kept for post history)
 */
export type VideoRetention = "pending" | "library" | "temporary" | "deleted";

export interface Video {
  id: string;
  /** Series name; the storage folder (videos/<name>/). */
  name: string;
  /** Episode label, e.g. "Tập 1"; the file name in that folder. */
  episode: string;
  /** "Name | Episode", kept in sync on every write (search, post history, default post title). */
  title: string;
  tags: string[];
  source: VideoSource;
  driveFileId: string | null;
  r2Key: string;
  contentType: string;
  sizeBytes: number;
  durationSec: number | null;
  status: VideoStatus;
  error: string | null;
  retention: VideoRetention;
  fileDeleted: boolean;
  postCount: number;
  lastPostedAt: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type PostStatus = "submitting" | "submitted" | "scheduled" | "partially_published" | "published" | "failed";
export type TargetStatus = "pending" | "processing" | "published" | "failed";

export interface PostTarget {
  status: TargetStatus;
  postUrl: string | null;
  error: string | null;
  /** The Upload-Post submission that last handled this platform. */
  submissionId: string | null;
  updatedAt: string;
}

/** One request to Upload-Post. `id` is our idempotency key and request_id. */
export interface Submission {
  id: string;
  requestId: string | null;
  jobId: string | null;
  platforms: Platform[];
  submittedAt: string;
}

export type YouTubePrivacy = "public" | "unlisted" | "private";
export const TIKTOK_PRIVACY_LEVELS = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"] as const;
export type TikTokPrivacy = (typeof TIKTOK_PRIVACY_LEVELS)[number];

export interface Post {
  id: string;
  videoId: string;
  videoTitle: string;
  platforms: Platform[];
  caption: string;
  captions: Partial<Record<Platform, string>>;
  youtube: { title: string; description: string; privacyStatus: YouTubePrivacy } | null;
  /** null privacyLevel = the TikTok account's default. */
  tiktok: { privacyLevel: TikTokPrivacy | null } | null;
  scheduledAt: string | null;
  timezone: string;
  status: PostStatus;
  error: string | null;
  submissions: Submission[];
  targets: Partial<Record<Platform, PostTarget>>;
  lastCheckedAt: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

/** Public app config for the UI (GET /api/config). */
export interface AppConfig {
  uploadPostUser: string;
  timezone: string;
  defaultPlatforms: Platform[];
  /** How far ahead a post can be scheduled (limited by presigned link lifetime unless a public R2 domain is set). */
  maxScheduleDays: number;
  /** Per-video size limit from Settings. */
  maxUploadBytes: number;
}

/** Team-wide settings, stored in Firestore `config/app`. */
export interface AppSettings {
  maxUploadBytes: number;
  updatedAt: string | null;
  updatedByName: string | null;
}

/** A user's linked Google Drive account. The refresh token never leaves the server. */
export interface DriveLink {
  email: string;
  linkedAt: string;
}

export interface Integrations {
  /** false until GOOGLE_OAUTH_CLIENT_ID / _SECRET and TOKEN_ENCRYPTION_KEY are set on the server. */
  googleDriveAvailable: boolean;
  googleDrive: DriveLink | null;
}

export interface PostDetail {
  post: Post;
  video: Video | null;
  /** False when the video file was deleted (temporary or removed), so failed platforms can't be retried. */
  canRetry: boolean;
}
