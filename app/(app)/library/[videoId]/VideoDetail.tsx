"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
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
import { PostsTable } from "@/components/posts/PostsTable";
import { useNotify } from "@/components/providers/ToastProvider";
import { EmptyState, PageHeader, VideoStatusChip } from "@/components/ui";
import { detailsComplete, VideoDetailsFields } from "@/components/VideoDetailsFields";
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
  const [details, setDetails] = useState<VideoDetails>({ name: video.name, episode: video.episode });
  const [tags, setTags] = useState(video.tags);
  const [saving, setSaving] = useState(false);
  const trimmed = { name: details.name.trim(), episode: details.episode.trim() };
  const renamed = trimmed.name !== video.name || trimmed.episode !== video.episode;
  const dirty = renamed || tags.join() !== video.tags.join();

  const save = async () => {
    setSaving(true);
    try {
      onSaved(await apiFetch<Video>(`/api/videos/${video.id}`, { method: "PATCH", body: { ...trimmed, tags } }));
      notify("Video updated");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Couldn't save", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <VideoDetailsFields value={details} onChange={setDetails} />
      {renamed && !video.fileDeleted && (
        <Typography variant="caption" color="text.secondary" component="p">
          Saving moves the file to its new folder and name in storage. Posts already published aren&apos;t affected.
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
        renderInput={(params) => <TextField {...params} label="Tags" placeholder="Add tag + Enter" />}
      />
      <div className="flex justify-end gap-2">
        <Button
          disabled={!dirty || saving}
          onClick={() => {
            setDetails({ name: video.name, episode: video.episode });
            setTags(video.tags);
          }}
        >
          Reset
        </Button>
        <Button variant="contained" disabled={!dirty || !detailsComplete(details) || saving} onClick={save}>
          Save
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
  const { data: posts } = usePosts(videoId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (error) {
    return (
      <EmptyState
        icon={<ArrowBackIcon sx={{ fontSize: 40 }} />}
        title="Video not found"
        description={error.message}
        action={
          <Button component={Link} href="/library" variant="outlined">
            Back to library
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
      notify("Video deleted", "info");
      router.push("/library");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Couldn't delete", "error");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const info: [string, ReactNode][] = [
    ["Status", <VideoStatusChip key="s" status={video.status} />],
    ["Stored", video.fileDeleted ? "File deleted" : inLibrary ? "Library (Cloudflare R2)" : "Temporary (deleted after posting)"],
    ["Source", video.source === "drive" ? "Google Drive import" : "Uploaded from computer"],
    ["Size", formatBytes(video.sizeBytes)],
    ["Duration", formatDuration(video.durationSec)],
    ["Added by", video.createdByName],
    ["Added", formatDateTime(video.createdAt)],
    ["Last posted", formatDateTime(video.lastPostedAt)],
  ];

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link href="/library" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-indigo-600">
            <ArrowBackIcon sx={{ fontSize: 16 }} /> Library
          </Link>
        }
        title={video.title}
        subtitle={`${video.postCount} post${video.postCount === 1 ? "" : "s"} used this video`}
        actions={
          inLibrary && (
            <>
              <Button color="error" variant="outlined" startIcon={<DeleteOutlineIcon />} onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
              <Button variant="contained" startIcon={<SendOutlinedIcon />} component={Link} href={`/compose?videoId=${video.id}`} disabled={video.status !== "ready"}>
                Create post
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
          {video.fileDeleted && <Alert severity="info">The file was removed from storage. Posts that already went live stay on each platform.</Alert>}
        </div>

        <div className="space-y-4">
          {inLibrary && (
            <Card className="p-5">
              <Typography variant="subtitle1" className="!mb-4">
                Details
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
        Posts using this video
      </Typography>
      {posts?.length ? (
        <PostsTable posts={posts} showVideo={false} />
      ) : (
        <EmptyState icon={<SendOutlinedIcon sx={{ fontSize: 40 }} />} title="Not posted yet" description="Create a post to publish this video to your linked accounts." />
      )}

      <Dialog open={confirmDelete} onClose={() => !deleting && setConfirmDelete(false)}>
        <DialogTitle>Delete this video?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            The file is removed from Cloudflare R2 and the video leaves the library. Posts already live stay on each platform. Videos with scheduled or
            still-publishing posts can&apos;t be deleted.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={remove} disabled={deleting} startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : undefined}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
