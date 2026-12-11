"use client";

import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Chip from "@mui/material/Chip";
import Link from "next/link";
import { VideoStatusChip } from "@/components/ui";
import { VideoThumb } from "@/components/VideoThumb";
import { formatBytes, formatDate } from "@/lib/format";
import type { Video } from "@/lib/types";

export function VideoCard({ video }: { video: Video }) {
  return (
    <Card className="group flex flex-col transition-shadow hover:shadow-lg">
      <CardActionArea component={Link} href={`/library/${video.id}`}>
        <VideoThumb video={video} />
      </CardActionArea>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/library/${video.id}`} className="line-clamp-2 text-sm font-semibold leading-snug hover:text-indigo-600">
            {video.title}
          </Link>
          {video.status !== "ready" && <VideoStatusChip status={video.status} />}
        </div>
        {video.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {video.tags.map((t) => (
              <Chip key={t} label={`#${t}`} size="small" variant="outlined" sx={{ height: 20, fontSize: 11 }} />
            ))}
          </div>
        )}
        {video.status === "failed" && video.error && <p className="line-clamp-2 text-xs text-red-600">{video.error}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs text-slate-500">
          <span className="truncate">
            {video.createdByName} · {formatDate(video.createdAt)}
          </span>
          <span className="shrink-0">{formatBytes(video.sizeBytes)}</span>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
          <span className="text-xs text-slate-500">
            {video.postCount > 0 ? `Đã đăng ${video.postCount} lần · gần nhất ${formatDate(video.lastPostedAt)}` : "Chưa đăng lần nào"}
          </span>
          {video.status === "ready" && (
            <Button size="small" component={Link} href={`/compose?videoId=${video.id}`} startIcon={<SendOutlinedIcon sx={{ fontSize: 16 }} />}>
              Đăng
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
