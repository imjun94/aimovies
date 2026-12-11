"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import SyncIcon from "@mui/icons-material/Sync";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import useSWR from "swr";
import { useSessionUser } from "@/components/auth/SessionProvider";
import { SyncDetailsDialog } from "@/components/library/SyncDetailsDialog";
import { PostsTable } from "@/components/posts/PostsTable";
import { useNotify } from "@/components/providers/ToastProvider";
import { EmptyState, PageHeader, VideoStatusChip } from "@/components/ui";
import { detailsComplete, trimDetails, VideoDetailsFields } from "@/components/VideoDetailsFields";
import { VideoThumb } from "@/components/VideoThumb";
import { apiFetch, useLibraryVideos, usePosts, useVideo } from "@/lib/client/api";
import { formatBytes, formatDateTime, formatDuration } from "@/lib/format";
import type { VideoDetails } from "@/lib/schemas";
import type { Video } from "@/lib/types";

function Player({ video }: { video: Video }) {
  const playable = video.status === "ready" && !video.fileDeleted;
  // Presigned GET links last 1 h; don't refetch on focus so playback isn't interrupted.
  const { data, error } = useSWR(playable ? `/api/videos/${video.id}/play-url` : null, (url: string) => apiFetch<{ url: string }>(url), {
    revalidateOnFocus: false,
  });
  if (!playable || error) return <VideoThumb video={video} size="large" />;
  if (!data) return <Skeleton variant="rectangular" className="!aspect-video !h-auto" />;
  return <video src={data.url} controls playsInline preload="metadata" className="aspect-video w-full bg-black" />;
}

function MetadataForm({ video, allTags, onSaved }: { video: Video; allTags: string[]; onSaved: (v: Video) => void }) {
  const notify = useNotify();
  const [details, setDetails] = useState<VideoDetails>({ genre: video.genre, name: video.name, episode: video.episode });
  const [tags, setTags] = useState(video.tags);
  const [saving, setSaving] = useState(false);
  const trimmed = trimDetails(details);
  const renamed = trimmed.genre !== video.genre || trimmed.name !== video.name || trimmed.episode !== video.episode;
  const dirty = renamed || tags.join() !== video.tags.join();

  const save = async () => {
    setSaving(true);
    try {
      onSaved(await apiFetch<Video>(`/api/videos/${video.id}`, { method: "PATCH", body: { ...trimmed, tags } }));
      notify("Đã cập nhật video");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không lưu được", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <VideoDetailsFields value={details} onChange={setDetails} stacked />
      {renamed && !video.fileDeleted && (
        <Typography variant="caption" color="text.secondary" component="p">
          Khi lưu, file sẽ được chuyển sang thư mục và tên mới trong kho lưu trữ. Các bài đã đăng không bị ảnh hưởng.
        </Typography>
      )}
      <Autocomplete
        multiple
        freeSolo
        options={allTags}
        value={tags}
        onChange={(_, v) => setTags([...new Set(v.map((t) => t.trim().toLowerCase()).filter(Boolean))])}
        renderValue={(value, getItemProps) =>
          value.map((option, index) => {
            const { key, ...itemProps } = getItemProps({ index });
            return <Chip key={key} size="small" label={`#${option}`} {...itemProps} />;
          })
        }
        renderInput={(params) => <TextField {...params} label="Thẻ" placeholder="Nhập thẻ rồi nhấn Enter" />}
      />
      <div className="flex justify-end gap-2">
        <Button
          disabled={!dirty || saving}
          onClick={() => {
            setDetails({ genre: video.genre, name: video.name, episode: video.episode });
            setTags(video.tags);
          }}
        >
          Đặt lại
        </Button>
        <Button variant="contained" disabled={!dirty || !detailsComplete(details) || saving} onClick={save}>
          Lưu
        </Button>
      </div>
    </div>
  );
}

export function VideoDetail() {
  const { videoId } = useParams<{ videoId: string }>();
  const router = useRouter();
  const notify = useNotify();
  const { data: video, error, mutate } = useVideo(videoId);
  const { data: library } = useLibraryVideos();
  const { data: posts, mutate: mutatePosts } = usePosts(videoId);
  const { isSuperAdmin } = useSessionUser();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (error) {
    return (
      <EmptyState
        icon={<ArrowBackIcon sx={{ fontSize: 40 }} />}
        title="Không tìm thấy video"
        description={error.message}
        action={
          <Button component={Link} href="/library" variant="outlined">
            Quay lại thư viện
          </Button>
        }
      />
    );
  }
  if (!video) return <Skeleton variant="rounded" height={420} />;

  const inLibrary = video.retention === "library";
  const allTags = [...new Set((library ?? []).flatMap((v) => v.tags))];

  const remove = async () => {
    setDeleting(true);
    try {
      await apiFetch(`/api/videos/${video.id}`, { method: "DELETE" });
      notify("Đã xoá video", "info");
      router.push("/library");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không xoá được", "error");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const info: [string, ReactNode][] = [
    ["Trạng thái", <VideoStatusChip key="s" status={video.status} />],
    ["Lưu trữ", video.fileDeleted ? "Đã xoá file" : inLibrary ? "Thư viện (Cloudflare R2)" : "Tạm thời (xoá sau khi đăng)"],
    ["Nguồn", video.source === "drive" ? "Nhập từ Google Drive" : "Tải lên từ máy tính"],
    ["Dung lượng", formatBytes(video.sizeBytes)],
    ["Thời lượng", formatDuration(video.durationSec)],
    ["Người thêm", video.createdByName],
    ["Ngày thêm", formatDateTime(video.createdAt)],
    ["Đăng gần nhất", formatDateTime(video.lastPostedAt)],
  ];

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link href="/library" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600">
            <ArrowBackIcon sx={{ fontSize: 16 }} /> Thư viện
          </Link>
        }
        title={video.title}
        subtitle={`${video.postCount} bài đăng đã dùng video này`}
        actions={
          inLibrary && (
            <>
              {isSuperAdmin && (
                <Button color="error" variant="outlined" startIcon={<DeleteOutlineIcon />} onClick={() => setConfirmDelete(true)}>
                  Xoá
                </Button>
              )}
              <Button variant="outlined" startIcon={<SyncIcon />} onClick={() => setSyncing(true)}>
                Đồng bộ thông tin
              </Button>
              <Button variant="contained" startIcon={<SendOutlinedIcon />} component={Link} href={`/compose?videoId=${video.id}`} disabled={video.status !== "ready"}>
                Tạo bài đăng
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card>
            <Player video={video} />
          </Card>
          {video.status === "failed" && <Alert severity="error">{video.error}</Alert>}
          {video.fileDeleted && <Alert severity="info">File đã bị xoá khỏi kho lưu trữ. Các bài đã đăng vẫn còn trên từng nền tảng.</Alert>}
        </div>

        <div className="space-y-4">
          {inLibrary && (
            <Card className="p-5">
              <Typography variant="subtitle1" className="!mb-4">
                Thông tin
              </Typography>
              <MetadataForm key={video.updatedAt} video={video} allTags={allTags} onSaved={(v) => mutate(v, { revalidate: false })} />
            </Card>
          )}
          <Card className="p-5">
            <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-2.5 text-sm">
              {info.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-slate-500">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>

      <Typography variant="h6" className="!mb-3 !mt-10">
        Bài đăng dùng video này
      </Typography>
      {posts?.length ? (
        <PostsTable
          posts={posts}
          showVideo={false}
          onDeleted={() => {
            void mutatePosts();
            void mutate();
          }}
        />
      ) : (
        <EmptyState icon={<SendOutlinedIcon sx={{ fontSize: 40 }} />} title="Chưa đăng lần nào" description="Tạo bài đăng để đăng video này lên các tài khoản đã liên kết." />
      )}

      <SyncDetailsDialog video={video} open={syncing} onClose={() => setSyncing(false)} onSaved={(v) => mutate(v, { revalidate: false })} />

      <Dialog open={confirmDelete} onClose={() => !deleting && setConfirmDelete(false)}>
        <DialogTitle>Xoá video này?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            File sẽ bị xoá khỏi Cloudflare R2 và video bị gỡ khỏi thư viện. Các bài đã đăng vẫn còn trên từng nền tảng. Không xoá được video còn bài
            đăng đang lên lịch hoặc đang đăng.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
            Huỷ
          </Button>
          <Button color="error" variant="contained" onClick={remove} disabled={deleting} startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : undefined}>
            Xoá
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
