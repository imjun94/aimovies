// Types mirror the Firestore data model in docs/video-posting-platform-architecture.md §5.

export type Role = "admin" | "editor" | "viewer";

export type Platform = "tiktok" | "instagram" | "youtube" | "facebook";

export interface Member {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  role: Role;
  active: boolean;
  createdAt: string;
}

export type VideoSource = "upload" | "drive";
export type VideoStatus = "uploading" | "importing" | "ready" | "failed";

export interface Video {
  id: string;
  title: string;
  tags: string[];
  source: VideoSource;
  driveFileId: string | null;
  r2Key: string;
  contentType: string;
  sizeBytes: number;
  durationSec: number | null;
  status: VideoStatus;
  /** 0–100 while uploading or importing. UI-only, not in Firestore. */
  progress?: number;
  error: string | null;
  postCount: number;
  lastPostedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type PostStatus =
  | "draft"
  | "submitting"
  | "submitted"
  | "scheduled"
  | "partially_published"
  | "published"
  | "failed";

export type TargetStatus = "pending" | "processing" | "published" | "failed";

export interface PostTarget {
  status: TargetStatus;
  postUrl: string | null;
  error: string | null;
  updatedAt: string;
}

export type YouTubePrivacy = "public" | "unlisted" | "private";
export type TikTokPrivacy =
  | "PUBLIC_TO_EVERYONE"
  | "MUTUAL_FOLLOW_FRIENDS"
  | "FOLLOWER_OF_CREATOR"
  | "SELF_ONLY";

export interface Post {
  id: string;
  videoId: string;
  videoR2Key: string;
  platforms: Platform[];
  caption: string;
  captions: Partial<Record<Platform, string>>;
  youtube: { title: string; description: string; privacyStatus: YouTubePrivacy } | null;
  tiktok: { privacyLevel: TikTokPrivacy } | null;
  scheduledAt: string | null;
  timezone: string;
  status: PostStatus;
  uploadPost: {
    requestId: string | null;
    jobId: string | null;
    submittedAt: string | null;
    lastCheckedAt: string | null;
  };
  targets: Partial<Record<Platform, PostTarget>>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  uploadPostUser: string;
  defaultPlatforms: Platform[];
  defaultTimezone: string;
  allowedEmailDomain: string | null;
}

export interface DriveFile {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  modifiedAt: string;
}
