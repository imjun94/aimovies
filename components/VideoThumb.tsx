"use client";

import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import CircularProgress from "@mui/material/CircularProgress";
import { formatDuration, thumbGradient } from "@/lib/format";
import type { Video } from "@/lib/types";

type Size = "compact" | "normal" | "large";

const playSize: Record<Size, { box: string; icon: number; spinner: number }> = {
  compact: { box: "h-6 w-6", icon: 18, spinner: 16 },
  normal: { box: "h-12 w-12", icon: 32, spinner: 36 },
  large: { box: "h-20 w-20", icon: 52, spinner: 56 },
};

export type ThumbVideo = Pick<Video, "id" | "status" | "source" | "durationSec">;

/** Placeholder thumbnail: a gradient derived from the video id, with status and duration overlays. */
export function VideoThumb({ video, className = "", size = "normal", progress }: { video: ThumbVideo; className?: string; size?: Size; progress?: number | null }) {
  const busy = video.status === "uploading" || video.status === "importing";
  const compact = size === "compact";
  return (
    <div
      className={`relative flex aspect-video items-center justify-center overflow-hidden ${className}`}
      style={{ background: video.status === "failed" ? "linear-gradient(135deg,#94a3b8,#475569)" : thumbGradient(video.id) }}
    >
      {busy ? (
        <div className="flex flex-col items-center gap-2 text-white">
          <CircularProgress
            variant={progress != null ? "determinate" : "indeterminate"}
            value={progress ?? undefined}
            size={playSize[size].spinner}
            sx={{ color: "white" }}
          />
          {!compact && (
            <span className="text-xs font-semibold">
              {video.status === "importing" ? "Đang sao chép từ Drive…" : `Đang tải lên${progress != null ? ` · ${progress}%` : "…"}`}
            </span>
          )}
        </div>
      ) : video.status === "failed" ? (
        <ErrorOutlineIcon sx={{ fontSize: playSize[size].icon, color: "white", opacity: 0.9 }} />
      ) : (
        <div className={`flex items-center justify-center rounded-full bg-black/25 backdrop-blur-sm ${playSize[size].box}`}>
          <PlayArrowRoundedIcon sx={{ fontSize: playSize[size].icon, color: "white" }} />
        </div>
      )}
      {!compact && video.source === "drive" && !busy && (
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-black/45 px-1.5 py-0.5 text-[11px] font-medium text-white">
          <CloudDownloadIcon sx={{ fontSize: 13 }} /> Drive
        </span>
      )}
      {!compact && video.durationSec != null && !busy && (
        <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[11px] text-white">
          {formatDuration(video.durationSec)}
        </span>
      )}
    </div>
  );
}
