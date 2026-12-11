"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CloseIcon from "@mui/icons-material/Close";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import type { IngestJob } from "@/lib/client/ingest";

/** One upload or Drive import in progress (or just finished / failed). */
export function IngestJobRow({ job, onDismiss }: { job: IngestJob; onDismiss?: () => void }) {
  const Icon = job.source === "drive" ? AddToDriveIcon : MovieOutlinedIcon;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <Icon className={job.source === "drive" ? "text-emerald-600" : "text-slate-400"} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{job.name}</span>
          {job.phase === "ready" && <CheckCircleIcon sx={{ fontSize: 16 }} className="text-emerald-600" />}
          {job.phase === "failed" && <ErrorOutlineIcon sx={{ fontSize: 16 }} className="text-red-600" />}
        </div>
        {job.phase === "transferring" && (
          <div className="mt-1.5 flex items-center gap-2">
            <LinearProgress className="flex-1" variant={job.progress != null ? "determinate" : "indeterminate"} value={job.progress ?? undefined} />
            <span className="w-28 text-right text-xs text-slate-500">
              {job.source === "drive" ? "Đang sao chép từ Drive…" : `Đã tải lên ${job.progress ?? 0}%`}
            </span>
          </div>
        )}
        {job.phase === "ready" && <div className="text-xs text-slate-500">Đã lưu trên R2 · sẵn sàng để đăng</div>}
        {job.phase === "failed" && <div className="text-xs text-red-600">{job.error}</div>}
      </div>
      {onDismiss && job.phase !== "transferring" && (
        <IconButton size="small" onClick={onDismiss} aria-label="Đóng">
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </div>
  );
}
