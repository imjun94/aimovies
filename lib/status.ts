import type { Post, PostStatus, PostTarget, Platform, TargetStatus, VideoStatus } from "./types";

export const PLATFORM_LABELS: Record<Platform, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", facebook: "Facebook" };

type ChipColor = "default" | "primary" | "secondary" | "success" | "warning" | "error" | "info";

export const postStatusMeta: Record<PostStatus, { label: string; color: ChipColor }> = {
  submitting: { label: "Đang gửi", color: "info" },
  submitted: { label: "Đang xử lý", color: "info" },
  scheduled: { label: "Đã lên lịch", color: "secondary" },
  partially_published: { label: "Đăng một phần", color: "warning" },
  published: { label: "Đã đăng", color: "success" },
  failed: { label: "Thất bại", color: "error" },
};

export const targetStatusMeta: Record<TargetStatus, { label: string; color: ChipColor }> = {
  pending: { label: "Đang chờ", color: "default" },
  processing: { label: "Đang xử lý", color: "info" },
  published: { label: "Đã đăng", color: "success" },
  failed: { label: "Thất bại", color: "error" },
};

export const videoStatusMeta: Record<VideoStatus, { label: string; color: ChipColor }> = {
  uploading: { label: "Đang tải lên", color: "info" },
  importing: { label: "Đang nhập", color: "info" },
  ready: { label: "Sẵn sàng", color: "success" },
  failed: { label: "Thất bại", color: "error" },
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
