"use client";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { postStatusMeta, targetStatusMeta, videoStatusMeta } from "@/lib/status";
import type { PostStatus, TargetStatus, VideoStatus } from "@/lib/types";

export function PageHeader({
  title,
  subtitle,
  actions,
  actionsPlacement = "inline",
  breadcrumb,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** "below": actions on their own row, aligned right (for headers with many actions). */
  actionsPlacement?: "inline" | "below";
  breadcrumb?: ReactNode;
}) {
  const layout = actionsPlacement === "below" ? "flex flex-col gap-3" : "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between";
  return (
    <div className={`mb-6 ${layout}`}>
      <div className="min-w-0">
        {breadcrumb && <div className="mb-1">{breadcrumb}</div>}
        <Typography variant="h5" component="h1" className="truncate">
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" className="mt-1">
            {subtitle}
          </Typography>
        )}
      </div>
      {actions && <div className={`flex flex-wrap gap-2 ${actionsPlacement === "below" ? "justify-end" : ""}`}>{actions}</div>}
    </div>
  );
}

export function PostStatusChip({ status, size = "small" }: { status: PostStatus; size?: "small" | "medium" }) {
  const m = postStatusMeta[status];
  return <Chip size={size} label={m.label} color={m.color} variant={status === "published" ? "filled" : "outlined"} />;
}

export function TargetStatusChip({ status }: { status: TargetStatus }) {
  const m = targetStatusMeta[status];
  return <Chip size="small" label={m.label} color={m.color} variant="outlined" />;
}

export function VideoStatusChip({ status }: { status: VideoStatus }) {
  const m = videoStatusMeta[status];
  return <Chip size="small" label={m.label} color={m.color} variant="outlined" />;
}

export function StatCard({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode }) {
  return (
    <Box className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4">
      {icon && <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand">{icon}</div>}
      <div>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h6" component="p" className="leading-tight">
          {value}
        </Typography>
        {hint && (
          <Typography variant="caption" color="text.secondary">
            {hint}
          </Typography>
        )}
      </div>
    </Box>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <div className="mb-3 text-slate-400">{icon}</div>
      <Typography variant="subtitle1">{title}</Typography>
      {description && (
        <Typography variant="body2" color="text.secondary" className="mt-1 max-w-md">
          {description}
        </Typography>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
