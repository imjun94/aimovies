"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import ReplayIcon from "@mui/icons-material/Replay";
import SyncIcon from "@mui/icons-material/Sync";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { platformMeta, PlatformIcon } from "@/components/PlatformIcon";
import { useMemberName, useStore } from "@/components/store/MockStore";
import { EmptyState, PageHeader, PostStatusChip, TargetStatusChip } from "@/components/ui";
import { VideoThumb } from "@/components/VideoThumb";
import { formatDateTime } from "@/lib/format";
import { failedPlatforms } from "@/lib/status";
import type { Platform, PostTarget } from "@/lib/types";

const TIKTOK_PRIVACY_LABEL: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

function KV({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PostDetail() {
  const { postId } = useParams<{ postId: string }>();
  const { posts, videos, can, retryPost, syncPost } = useStore();
  const memberName = useMemberName();
  const post = posts.find((p) => p.id === postId);

  if (!post) {
    return (
      <EmptyState
        icon={<ArrowBackIcon sx={{ fontSize: 40 }} />}
        title="Post not found"
        action={
          <Button component={Link} href="/posts" variant="outlined">
            Back to posts
          </Button>
        }
      />
    );
  }

  const video = videos.find((v) => v.id === post.videoId);
  const failed = failedPlatforms(post);
  const targets = post.platforms.map((p) => [p, post.targets[p]] as [Platform, PostTarget | undefined]);
  const published = targets.filter(([, t]) => t?.status === "published").length;

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link href="/posts" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-indigo-600">
            <ArrowBackIcon sx={{ fontSize: 16 }} /> Posts
          </Link>
        }
        title={
          <span className="flex items-center gap-3">
            {post.caption}
            <PostStatusChip status={post.status} size="medium" />
          </span>
        }
        subtitle={`Created by ${memberName(post.createdBy)} · ${formatDateTime(post.createdAt)}`}
        actions={
          <>
            <Button variant="outlined" startIcon={<SyncIcon />} onClick={() => syncPost(post.id)} disabled={post.status === "submitting"}>
              Sync status
            </Button>
            {can.post && failed.length > 0 && (
              <Button variant="contained" color="error" startIcon={<ReplayIcon />} onClick={() => retryPost(post.id)}>
                Retry {failed.length} failed
              </Button>
            )}
          </>
        }
      />

      {post.status === "submitting" && (
        <Alert severity="info" className="!mb-4" icon={false}>
          <div className="mb-2">Sending to Upload-Post…</div>
          <LinearProgress />
        </Alert>
      )}
      {post.status === "scheduled" && (
        <Alert severity="info" className="!mb-4" icon={false}>
          Scheduled for <b>{formatDateTime(post.scheduledAt)}</b> ({post.timezone}). Upload-Post publishes it at that time.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <Typography variant="subtitle1">Platforms</Typography>
              <span className="text-sm text-slate-500">
                {published} / {targets.length} published
              </span>
            </div>
            <LinearProgress variant="determinate" value={(published / Math.max(targets.length, 1)) * 100} color="success" className="!mb-4 !h-1.5 !rounded-full" />
            <ul className="divide-y divide-slate-100">
              {targets.map(([p, t]) => (
                <li key={p} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <div className="flex flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200">
                      <PlatformIcon platform={p} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        {platformMeta[p].label}
                        {t && <TargetStatusChip status={t.status} />}
                      </div>
                      <div className="text-xs text-slate-500">Updated {formatDateTime(t?.updatedAt ?? null)}</div>
                      {t?.error && <div className="mt-1 text-xs text-red-600">{t.error}</div>}
                    </div>
                  </div>
                  {t?.postUrl && (
                    <Button size="small" endIcon={<OpenInNewIcon sx={{ fontSize: 14 }} />} href={t.postUrl} target="_blank" rel="noreferrer">
                      Open post
                    </Button>
                  )}
                  {t?.status === "processing" && <LinearProgress className="w-24" />}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <Typography variant="subtitle1" className="!mb-4">
              Content
            </Typography>
            <div className="space-y-4">
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Default caption</div>
                <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{post.caption}</p>
              </div>
              {(Object.entries(post.captions) as [Platform, string][]).map(([p, c]) => (
                <div key={p}>
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <PlatformIcon platform={p} sx={{ fontSize: 14 }} /> {platformMeta[p].label} caption
                  </div>
                  <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{c}</p>
                </div>
              ))}
              {post.youtube && (
                <KV
                  rows={[
                    ["YouTube title", post.youtube.title],
                    ["Description", post.youtube.description || "—"],
                    ["Privacy", <span key="p" className="capitalize">{post.youtube.privacyStatus}</span>],
                  ]}
                />
              )}
              {post.tiktok && <KV rows={[["TikTok viewers", TIKTOK_PRIVACY_LABEL[post.tiktok.privacyLevel]]]} />}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {video && (
            <Card>
              <Link href={`/library/${video.id}`}>
                <VideoThumb video={video} />
              </Link>
              <div className="p-4">
                <Link href={`/library/${video.id}`} className="text-sm font-semibold hover:text-indigo-600">
                  {video.title}
                </Link>
                <div className="mt-1 font-mono text-xs text-slate-500">{post.videoR2Key}</div>
              </div>
            </Card>
          )}
          <Card className="p-5">
            <Typography variant="subtitle2" className="!mb-3">
              Upload-Post
            </Typography>
            <KV
              rows={[
                ["Request ID", <code key="r">{post.uploadPost.requestId ?? "—"}</code>],
                ["Job ID", <code key="j">{post.uploadPost.jobId ?? "—"}</code>],
                ["Idempotency key", <code key="i">{post.id}</code>],
                ["Submitted", formatDateTime(post.uploadPost.submittedAt)],
                ["Last checked", formatDateTime(post.uploadPost.lastCheckedAt)],
                ["Timezone", post.timezone],
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
