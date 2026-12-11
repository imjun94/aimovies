"use client";

import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { platformMeta, PlatformIcon } from "@/components/PlatformIcon";
import { PostStatusChip } from "@/components/ui";
import { VideoThumb } from "@/components/VideoThumb";
import { formatDateTime } from "@/lib/format";
import { targetStatusMeta } from "@/lib/status";
import type { Platform, Post } from "@/lib/types";

const dotColor: Record<string, string> = {
  pending: "bg-slate-300",
  processing: "bg-sky-500 animate-pulse",
  published: "bg-emerald-500",
  failed: "bg-red-500",
};

export function TargetIcons({ post }: { post: Post }) {
  return (
    <div className="flex gap-1.5">
      {post.platforms.map((p: Platform) => {
        const t = post.targets[p];
        return (
          <Tooltip key={p} title={`${platformMeta[p].label}: ${t ? targetStatusMeta[t.status].label : "—"}`}>
            <span className="relative flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white">
              <PlatformIcon platform={p} sx={{ fontSize: 16 }} />
              {t && <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${dotColor[t.status]}`} />}
            </span>
          </Tooltip>
        );
      })}
    </div>
  );
}

export function PostsTable({ posts, showVideo = true }: { posts: Post[]; showVideo?: boolean }) {
  const router = useRouter();

  return (
    <TableContainer className="rounded-2xl border border-slate-200 bg-white">
      <Table size="small">
        <TableHead>
          <TableRow>
            {showVideo && <TableCell>Video</TableCell>}
            <TableCell>Chú thích</TableCell>
            <TableCell>Nền tảng</TableCell>
            <TableCell>Trạng thái</TableCell>
            <TableCell>Thời gian</TableCell>
            <TableCell>Người đăng</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {posts.map((post) => {
            return (
              <TableRow key={post.id} hover className="cursor-pointer" onClick={() => router.push(`/posts/${post.id}`)}>
                {showVideo && (
                  <TableCell sx={{ py: 1.25 }}>
                    <div className="flex items-center gap-3">
                      <VideoThumb video={{ id: post.videoId, status: "ready", source: "upload", durationSec: null }} size="compact" className="w-20 shrink-0 rounded-md" />
                      <span className="line-clamp-2 max-w-[200px] text-sm font-medium">{post.videoTitle}</span>
                    </div>
                  </TableCell>
                )}
                <TableCell>
                  <Link href={`/posts/${post.id}`} className="line-clamp-2 max-w-xs text-sm hover:text-indigo-600" onClick={(e) => e.stopPropagation()}>
                    {post.caption}
                  </Link>
                </TableCell>
                <TableCell>
                  <TargetIcons post={post} />
                </TableCell>
                <TableCell>
                  <PostStatusChip status={post.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm">
                  {post.scheduledAt ? (
                    <span>
                      <span className="block text-xs text-slate-500">Đã lên lịch</span>
                      {formatDateTime(post.scheduledAt)}
                    </span>
                  ) : (
                    formatDateTime(post.createdAt)
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm">{post.createdByName}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
