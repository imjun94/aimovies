import type { Post, PostStatus, PostTarget, Platform, TargetStatus, VideoStatus } from "./types";

type ChipColor = "default" | "primary" | "secondary" | "success" | "warning" | "error" | "info";

export const postStatusMeta: Record<PostStatus, { label: string; color: ChipColor }> = {
  draft: { label: "Draft", color: "default" },
  submitting: { label: "Submitting", color: "info" },
  submitted: { label: "Processing", color: "info" },
  scheduled: { label: "Scheduled", color: "secondary" },
  partially_published: { label: "Partially published", color: "warning" },
  published: { label: "Published", color: "success" },
  failed: { label: "Failed", color: "error" },
};

export const targetStatusMeta: Record<TargetStatus, { label: string; color: ChipColor }> = {
  pending: { label: "Pending", color: "default" },
  processing: { label: "Processing", color: "info" },
  published: { label: "Published", color: "success" },
  failed: { label: "Failed", color: "error" },
};

export const videoStatusMeta: Record<VideoStatus, { label: string; color: ChipColor }> = {
  uploading: { label: "Uploading", color: "info" },
  importing: { label: "Importing", color: "info" },
  ready: { label: "Ready", color: "success" },
  failed: { label: "Failed", color: "error" },
};

/** Overall status derived from targets, per architecture §10 step 4. */
export function deriveOverallStatus(post: Post): PostStatus {
  const targets = Object.values(post.targets) as PostTarget[];
  if (targets.length === 0) return post.status;
  const published = targets.filter((t) => t.status === "published").length;
  const failed = targets.filter((t) => t.status === "failed").length;
  if (published === targets.length) return "published";
  if (failed === targets.length) return "failed";
  if (published > 0 && published + failed === targets.length) return "partially_published";
  return post.scheduledAt && post.status === "scheduled" ? "scheduled" : "submitted";
}

export const OPEN_POST_STATUSES: PostStatus[] = ["submitted", "scheduled", "partially_published"];

export function failedPlatforms(post: Post): Platform[] {
  return (Object.entries(post.targets) as [Platform, PostTarget][])
    .filter(([, t]) => t.status === "failed")
    .map(([p]) => p);
}
