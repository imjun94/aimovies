"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import ReplayIcon from "@mui/icons-material/Replay";
import SyncIcon from "@mui/icons-material/Sync";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useSessionUser } from "@/components/auth/SessionProvider";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { platformMeta, PlatformIcon } from "@/components/PlatformIcon";
import { DELETE_POST_NOTE } from "@/components/posts/PostsTable";
import { useNotify } from "@/components/providers/ToastProvider";
import { EmptyState, PageHeader, PostStatusChip, TargetStatusChip } from "@/components/ui";
import { VideoThumb } from "@/components/VideoThumb";
import { formatDateTime } from "@/lib/format";
import { apiFetch, usePostDetail } from "@/lib/client/api";
import { failedPlatforms, OPEN_POST_STATUSES } from "@/lib/status";
import type { Platform, Post, PostTarget } from "@/lib/types";

const TIKTOK_PRIVACY_LABEL: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Mọi người",
  MUTUAL_FOLLOW_FRIENDS: "Bạn bè",
  FOLLOWER_OF_CREATOR: "Người theo dõi",
  SELF_ONLY: "Chỉ mình tôi",
};

const YOUTUBE_PRIVACY_LABEL: Record<string, string> = {
  public: "Công khai",
  unlisted: "Không công khai",
  private: "Riêng tư",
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
  const notify = useNotify();
  const { data, error, mutate } = usePostDetail(postId);
  const [busy, setBusy] = useState<"sync" | "retry" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const router = useRouter();
  const { isSuperAdmin } = useSessionUser();
  const open = !!data && OPEN_POST_STATUSES.includes(data.post.status);

  const sync = useCallback(async () => {
    await apiFetch<Post>(`/api/posts/${postId}/sync`, { method: "POST" });
    await mutate();
  }, [mutate, postId]);

  // While platforms are publishing, sync with Upload-Post every 10 s (it caches status for a few seconds).
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => void sync().catch(() => undefined), 10_000);
    return () => clearInterval(timer);
  }, [open, sync]);

  const run = async (kind: "sync" | "retry") => {
    setBusy(kind);
    try {
      if (kind === "sync") await sync();
      else {
        const post = await apiFetch<Post>(`/api/posts/${postId}/retry`, { method: "POST" });
        await mutate();
        notify(post.error ? post.error : "Đang thử lại các nền tảng thất bại", post.error ? "error" : "info");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Yêu cầu thất bại", "error");
    } finally {
      setBusy(null);
    }
  };

  if (!data && !error) return <Skeleton variant="rounded" height={420} />;
  const post = data?.post;

  if (!post || !data) {
    return (
      <EmptyState
        icon={<ArrowBackIcon sx={{ fontSize: 40 }} />}
        title="Không tìm thấy bài đăng"
        description={error?.message}
        action={
          <Button component={Link} href="/posts" variant="outlined">
            Quay lại danh sách bài đăng
          </Button>
        }
      />
    );
  }

  const { video, canRetry } = data;
  const failed = failedPlatforms(post);
  const targets = post.platforms.map((p) => [p, post.targets[p]] as [Platform, PostTarget | undefined]);
  const published = targets.filter(([, t]) => t?.status === "published").length;

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link href="/posts" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-indigo-600">
            <ArrowBackIcon sx={{ fontSize: 16 }} /> Bài đăng
          </Link>
        }
        title={
          <span className="flex items-center gap-3">
            {post.caption}
            <PostStatusChip status={post.status} size="medium" />
          </span>
        }
        subtitle={`Tạo bởi ${post.createdByName} · ${formatDateTime(post.createdAt)}`}
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={busy === "sync" ? <CircularProgress size={16} /> : <SyncIcon />}
              onClick={() => run("sync")}
              disabled={!open || busy !== null}
            >
              Đồng bộ trạng thái
            </Button>
            {failed.length > 0 && (
              <Button
                variant="contained"
                color="error"
                startIcon={busy === "retry" ? <CircularProgress size={16} color="inherit" /> : <ReplayIcon />}
                onClick={() => run("retry")}
                disabled={!canRetry || busy !== null}
              >
                Thử lại {failed.length} nền tảng thất bại
              </Button>
            )}
            {isSuperAdmin && (
              <Button color="error" variant="outlined" startIcon={<DeleteOutlineIcon />} onClick={() => setConfirmDelete(true)} disabled={open || busy !== null}>
                Xoá
              </Button>
            )}
          </>
        }
      />
      <ConfirmDeleteDialog
        open={confirmDelete}
        title="Xoá bài đăng này?"
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await apiFetch(`/api/posts/${post.id}`, { method: "DELETE" });
          notify("Đã xoá bài đăng");
          router.replace("/posts");
        }}
      >
        {DELETE_POST_NOTE}
      </ConfirmDeleteDialog>

      {post.status === "submitting" && (
        <Alert severity="info" className="!mb-4" icon={false}>
          <div className="mb-2">Đang gửi tới Upload-Post…</div>
          <LinearProgress />
        </Alert>
      )}
      {post.error && (
        <Alert severity="error" className="!mb-4">
          {post.error}
        </Alert>
      )}
      {failed.length > 0 && !canRetry && (
        <Alert severity="warning" className="!mb-4">
          File video đã bị xoá khỏi kho lưu trữ, nên không thể thử lại các nền tảng thất bại.
        </Alert>
      )}
      {post.status === "scheduled" && (
        <Alert severity="info" className="!mb-4" icon={false}>
          Đã lên lịch lúc <b>{formatDateTime(post.scheduledAt)}</b> ({post.timezone}). Upload-Post sẽ đăng vào thời điểm đó.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <Typography variant="subtitle1">Nền tảng</Typography>
              <span className="text-sm text-slate-500">
                Đã đăng {published} / {targets.length}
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
                      <div className="text-xs text-slate-500">Cập nhật {formatDateTime(t?.updatedAt ?? null)}</div>
                      {t?.error && <div className="mt-1 text-xs text-red-600">{t.error}</div>}
                    </div>
                  </div>
                  {t?.postUrl && (
                    <Button size="small" endIcon={<OpenInNewIcon sx={{ fontSize: 14 }} />} href={t.postUrl} target="_blank" rel="noreferrer">
                      Mở bài đăng
                    </Button>
                  )}
                  {t?.status === "processing" && <LinearProgress className="w-24" />}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <Typography variant="subtitle1" className="!mb-4">
              Nội dung
            </Typography>
            <div className="space-y-4">
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Chú thích mặc định</div>
                <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{post.caption}</p>
              </div>
              {(Object.entries(post.captions) as [Platform, string][]).map(([p, c]) => (
                <div key={p}>
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <PlatformIcon platform={p} sx={{ fontSize: 14 }} /> Chú thích {platformMeta[p].label}
                  </div>
                  <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{c}</p>
                </div>
              ))}
              {post.youtube && (
                <KV
                  rows={[
                    ["Tiêu đề YouTube", post.youtube.title],
                    ["Mô tả", post.youtube.description || "—"],
                    ["Quyền riêng tư", YOUTUBE_PRIVACY_LABEL[post.youtube.privacyStatus] ?? post.youtube.privacyStatus],
                  ]}
                />
              )}
              {post.tiktok && <KV rows={[["Người xem TikTok", post.tiktok.privacyLevel ? TIKTOK_PRIVACY_LABEL[post.tiktok.privacyLevel] : "Mặc định của tài khoản"]]} />}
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
                <div className="mt-1 text-xs text-slate-500">
                  {video.fileDeleted ? "File đã bị xoá khỏi kho lưu trữ" : video.retention === "library" ? "Đã lưu trong thư viện" : "Tạm thời: tự xoá sau khi đăng"}
                </div>
              </div>
            </Card>
          )}
          <Card className="p-5">
            <Typography variant="subtitle2" className="!mb-3">
              Upload-Post
            </Typography>
            <div className="space-y-4">
              {post.submissions.length === 0 && <p className="text-sm text-slate-500">Chưa gửi.</p>}
              {post.submissions.map((sub, i) => (
                <KV
                  key={sub.id}
                  rows={[
                    [i === 0 ? "Yêu cầu" : `Thử lại ${i}`, <code key="r" className="text-xs">{sub.requestId ?? sub.jobId ?? sub.id}</code>],
                    ["Nền tảng", sub.platforms.map((p) => platformMeta[p].label).join(", ")],
                    ["Đã gửi lúc", formatDateTime(sub.submittedAt)],
                  ]}
                />
              ))}
              <KV rows={[["Kiểm tra lần cuối", formatDateTime(post.lastCheckedAt)]]} />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
