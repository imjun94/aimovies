import type { Post, PostStatus, PostTarget, Platform, TargetStatus, VideoStatus } from "./types";

type ChipColor = "default" | "primary" | "secondary" | "success" | "warning" | "error" | "info";

export const postStatusMeta: Record<PostStatus, { label: string; color: ChipColor }> = {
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

/** Posts whose platforms are still publishing (or waiting for their schedule). */
export const OPEN_POST_STATUSES: PostStatus[] = ["submitting", "submitted", "scheduled"];

export const isOpenTarget = (t: PostTarget | undefined) => t?.status === "pending" || t?.status === "processing";

/** Overall status from the per-platform targets (architecture §10, step 4). */
export function deriveOverallStatus(post: Pick<Post, "targets" | "scheduledAt">): PostStatus {
  const targets = Object.values(post.targets) as PostTarget[];
  const published = targets.filter((t) => t.status === "published").length;
  const failed = targets.filter((t) => t.status === "failed").length;
  if (targets.length > 0 && published === targets.length) return "published";
  if (targets.length > 0 && failed === targets.length) return "failed";
  if (targets.length > 0 && published + failed === targets.length) return "partially_published";
  const waitingForSchedule = post.scheduledAt && Date.parse(post.scheduledAt) > Date.now() && targets.every((t) => t.status !== "processing" && t.status !== "published");
  return waitingForSchedule ? "scheduled" : "submitted";
}

export function failedPlatforms(post: Post): Platform[] {
  return (Object.entries(post.targets) as [Platform, PostTarget][])
    .filter(([, t]) => t.status === "failed")
    .map(([p]) => p);
}
