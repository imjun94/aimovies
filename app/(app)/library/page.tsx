"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import SearchIcon from "@mui/icons-material/Search";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useMemo, useState } from "react";
import { DriveImportDialog } from "@/components/library/DriveImportDialog";
import { UploadDialog } from "@/components/library/UploadDialog";
import { VideoCard } from "@/components/library/VideoCard";
import { useStore } from "@/components/store/MockStore";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import type { VideoStatus } from "@/lib/types";

type StatusFilter = "all" | VideoStatus | "in_progress";
type Sort = "newest" | "oldest" | "most_posted";

export default function LibraryPage() {
  const { videos, posts, can } = useStore();
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);

  const allTags = useMemo(() => [...new Set(videos.flatMap((v) => v.tags))].sort(), [videos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos
      .filter((v) => !q || v.title.toLowerCase().includes(q) || v.tags.some((t) => t.toLowerCase().includes(q)))
      .filter((v) => !tag || v.tags.includes(tag))
      .filter((v) =>
        status === "all" ? true : status === "in_progress" ? v.status === "uploading" || v.status === "importing" : v.status === status,
      )
      .sort((a, b) =>
        sort === "most_posted" ? b.postCount - a.postCount : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt),
      );
  }, [videos, query, tag, status, sort]);

  const ready = videos.filter((v) => v.status === "ready").length;
  const scheduled = posts.filter((p) => p.status === "scheduled").length;
  const published = posts.filter((p) => p.status === "published" || p.status === "partially_published").length;

  return (
    <>
      <PageHeader
        title="Video library"
        subtitle="Every video is stored in R2 and ready to post to any linked account."
        actions={
          can.upload && (
            <>
              <Button variant="outlined" startIcon={<AddToDriveIcon />} onClick={() => setDriveOpen(true)}>
                Import from Drive
              </Button>
              <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} onClick={() => setUploadOpen(true)}>
                Upload
              </Button>
            </>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Videos" value={videos.length} icon={<VideoLibraryOutlinedIcon />} />
        <StatCard label="Ready to post" value={ready} icon={<CheckCircleOutlineIcon />} />
        <StatCard label="Published posts" value={published} icon={<CloudUploadOutlinedIcon />} />
        <StatCard label="Scheduled" value={scheduled} icon={<EventOutlinedIcon />} />
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 md:flex-row md:items-center">
        <TextField
          placeholder="Search title or tag"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="md:w-72"
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
        />
        <ToggleButtonGroup size="small" exclusive value={status} onChange={(_, v) => v && setStatus(v)}>
          <ToggleButton value="all">All</ToggleButton>
          <ToggleButton value="ready">Ready</ToggleButton>
          <ToggleButton value="in_progress">In progress</ToggleButton>
          <ToggleButton value="failed">Failed</ToggleButton>
        </ToggleButtonGroup>
        <TextField select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="md:ml-auto md:w-44" label="Sort">
          <MenuItem value="newest">Newest first</MenuItem>
          <MenuItem value="oldest">Oldest first</MenuItem>
          <MenuItem value="most_posted">Most posted</MenuItem>
        </TextField>
      </div>

      <div className="mb-5 flex flex-wrap gap-1.5">
        <Chip label="All tags" size="small" color={tag === null ? "primary" : "default"} onClick={() => setTag(null)} />
        {allTags.map((t) => (
          <Chip key={t} label={`#${t}`} size="small" color={tag === t ? "primary" : "default"} variant={tag === t ? "filled" : "outlined"} onClick={() => setTag(tag === t ? null : t)} />
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<VideoLibraryOutlinedIcon sx={{ fontSize: 48 }} />}
          title="No videos match"
          description="Try another search or filter, or upload a new video."
          action={
            <Button
              onClick={() => {
                setQuery("");
                setTag(null);
                setStatus("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />
      <DriveImportDialog open={driveOpen} onClose={() => setDriveOpen(false)} />
    </>
  );
}
