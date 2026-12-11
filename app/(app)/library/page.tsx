"use client";

import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import SearchIcon from "@mui/icons-material/Search";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useMemo, useState } from "react";
import { useDriveLinkOutcome } from "@/components/DriveButton";
import { AddVideoDialog } from "@/components/library/AddVideoDialog";
import { IngestJobRow } from "@/components/library/IngestJobRow";
import { VideoCard } from "@/components/library/VideoCard";
import { useNotify } from "@/components/providers/ToastProvider";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { useLibraryVideos, usePosts } from "@/lib/client/api";
import { useIngestJobs } from "@/lib/client/ingest";
import type { VideoStatus } from "@/lib/types";

type StatusFilter = "all" | VideoStatus;
type Sort = "newest" | "oldest" | "most_posted";

export default function LibraryPage() {
  const notify = useNotify();
  useDriveLinkOutcome();
  const { data: videos, error, isLoading, mutate } = useLibraryVideos();
  const { data: posts } = usePosts();
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<Sort>("newest");

  const [adding, setAdding] = useState(false);
  const { jobs, uploadFile, importFromDrive, dismiss } = useIngestJobs({
    saveToLibrary: true,
    onReady: (video) => {
      notify(`Đã thêm “${video.title}” vào thư viện`);
      void mutate();
    },
    onError: (message) => notify(message, "error"),
  });

  const allTags = useMemo(() => [...new Set((videos ?? []).flatMap((v) => v.tags))].sort(), [videos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (videos ?? [])
      .filter((v) => !q || v.title.toLowerCase().includes(q) || v.genre.toLowerCase().includes(q) || v.tags.some((t) => t.includes(q)))
      .filter((v) => !tag || v.tags.includes(tag))
      .filter((v) => status === "all" || v.status === status)
      .sort((a, b) =>
        sort === "most_posted" ? b.postCount - a.postCount : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt),
      );
  }, [videos, query, tag, status, sort]);

  const ready = videos?.filter((v) => v.status === "ready").length ?? 0;
  const published = posts?.filter((p) => p.status === "published" || p.status === "partially_published").length ?? 0;
  const scheduled = posts?.filter((p) => p.status === "scheduled").length ?? 0;

  return (
    <>
      <PageHeader
        title="Thư viện video"
        subtitle="Video lưu trên Cloudflare R2, sẵn sàng để đăng lại bất cứ lúc nào."
        actions={
          <>
            <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} onClick={() => setAdding(true)}>
              Thêm video
            </Button>
          </>
        }
      />

      <AddVideoDialog open={adding} onClose={() => setAdding(false)} onUpload={uploadFile} onPickFromDrive={(d) => void importFromDrive(d)} />

      {jobs.length > 0 && (
        <div className="mb-6 grid gap-2 md:grid-cols-2">
          {jobs.map((job) => (
            <IngestJobRow key={job.key} job={job} onDismiss={() => dismiss(job.key)} />
          ))}
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Video" value={videos?.length ?? "—"} icon={<VideoLibraryOutlinedIcon />} />
        <StatCard label="Sẵn sàng để đăng" value={videos ? ready : "—"} icon={<CheckCircleOutlineIcon />} />
        <StatCard label="Bài đã đăng" value={posts ? published : "—"} icon={<CloudUploadOutlinedIcon />} />
        <StatCard label="Đã lên lịch" value={posts ? scheduled : "—"} icon={<EventOutlinedIcon />} />
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 md:flex-row md:items-center">
        <TextField
          placeholder="Tìm theo tiêu đề hoặc thẻ"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="md:w-72"
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
        />
        <ToggleButtonGroup size="small" exclusive value={status} onChange={(_, v) => v && setStatus(v)}>
          <ToggleButton value="all">Tất cả</ToggleButton>
          <ToggleButton value="ready">Sẵn sàng</ToggleButton>
          <ToggleButton value="failed">Thất bại</ToggleButton>
        </ToggleButtonGroup>
        <TextField select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="md:ml-auto md:w-44" label="Sắp xếp">
          <MenuItem value="newest">Mới nhất</MenuItem>
          <MenuItem value="oldest">Cũ nhất</MenuItem>
          <MenuItem value="most_posted">Đăng nhiều nhất</MenuItem>
        </TextField>
      </div>

      {allTags.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-1.5">
          <Chip label="Tất cả thẻ" size="small" color={tag === null ? "primary" : "default"} onClick={() => setTag(null)} />
          {allTags.map((t) => (
            <Chip key={t} label={`#${t}`} size="small" color={tag === t ? "primary" : "default"} variant={tag === t ? "filled" : "outlined"} onClick={() => setTag(tag === t ? null : t)} />
          ))}
        </div>
      )}

      {error ? (
        <Alert severity="error">{error.message}</Alert>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} variant="rounded" height={260} />
          ))}
        </div>
      ) : videos?.length === 0 ? (
        <EmptyState
          icon={<VideoLibraryOutlinedIcon sx={{ fontSize: 48 }} />}
          title="Chưa có video nào"
          description="Tải file MP4 lên từ máy tính hoặc nhập từ Google Drive. Video bạn đăng có bật “Lưu vào thư viện” cũng sẽ hiện ở đây."
          action={
            <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} onClick={() => setAdding(true)}>
              Thêm video
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<VideoLibraryOutlinedIcon sx={{ fontSize: 48 }} />}
          title="Không có video nào khớp"
          action={
            <Button
              onClick={() => {
                setQuery("");
                setTag(null);
                setStatus("all");
              }}
            >
              Xoá bộ lọc
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((v) => (
            <VideoCard key={v.id} video={v} onDeleted={() => void mutate()} />
          ))}
        </div>
      )}
    </>
  );
}
