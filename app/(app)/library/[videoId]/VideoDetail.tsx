"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import ReplayIcon from "@mui/icons-material/Replay";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import LinearProgress from "@mui/material/LinearProgress";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { PostsTable } from "@/components/posts/PostsTable";
import { useMemberName, useStore } from "@/components/store/MockStore";
import { EmptyState, PageHeader, VideoStatusChip } from "@/components/ui";
import { VideoThumb } from "@/components/VideoThumb";
import { formatBytes, formatDateTime, formatDuration } from "@/lib/format";
import type { Video } from "@/lib/types";

function MetadataForm({ video, allTags }: { video: Video; allTags: string[] }) {
  const { can, updateVideo } = useStore();
  const [title, setTitle] = useState(video.title);
  const [tags, setTags] = useState(video.tags);
  const dirty = title !== video.title || tags.join() !== video.tags.join();

  return (
    <div className="space-y-4">
      <TextField label="Internal title" fullWidth value={title} onChange={(e) => setTitle(e.target.value)} disabled={!can.upload} />
      <Autocomplete
        multiple
        freeSolo
        options={allTags}
        value={tags}
        onChange={(_, v) => setTags(v.map((t) => t.trim().toLowerCase()).filter(Boolean))}
        disabled={!can.upload}
        renderValue={(value, getItemProps) =>
          value.map((option, index) => {
            const { key, ...itemProps } = getItemProps({ index });
            return <Chip key={key} size="small" label={`#${option}`} {...itemProps} />;
          })
        }
        renderInput={(params) => <TextField {...params} label="Tags" placeholder="Add tag + Enter" />}
      />
      {can.upload && (
        <div className="flex justify-end gap-2">
          <Button
            disabled={!dirty}
            onClick={() => {
              setTitle(video.title);
              setTags(video.tags);
            }}
          >
            Reset
          </Button>
          <Button variant="contained" disabled={!dirty || !title.trim()} onClick={() => updateVideo(video.id, { title: title.trim(), tags })}>
            Save
          </Button>
        </div>
      )}
    </div>
  );
}

export function VideoDetail() {
  const { videoId } = useParams<{ videoId: string }>();
  const router = useRouter();
  const { videos, posts, can, deleteVideo } = useStore();
  const memberName = useMemberName();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const video = videos.find((v) => v.id === videoId);
  if (!video) {
    return (
      <EmptyState
        icon={<ArrowBackIcon sx={{ fontSize: 40 }} />}
        title="Video not found"
        description="It may have been deleted."
        action={
          <Button component={Link} href="/library" variant="outlined">
            Back to library
          </Button>
        }
      />
    );
  }

  const videoPosts = posts.filter((p) => p.videoId === video.id);
  const allTags = [...new Set(videos.flatMap((v) => v.tags))];
  const busy = video.status === "uploading" || video.status === "importing";

  const info: [string, React.ReactNode][] = [
    ["Status", <VideoStatusChip key="s" status={video.status} />],
    ["Source", video.source === "drive" ? "Google Drive import" : "Uploaded from computer"],
    ["Size", formatBytes(video.sizeBytes)],
    ["Duration", formatDuration(video.durationSec)],
    ["Format", video.contentType],
    ["R2 key", <code key="k" className="break-all rounded bg-slate-100 px-1 text-xs">{video.r2Key}</code>],
    ["Added by", memberName(video.createdBy)],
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
          <>
            {can.admin && (
              <Button color="error" variant="outlined" startIcon={<DeleteOutlineIcon />} onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
            {can.post && (
              <Button variant="contained" startIcon={<SendOutlinedIcon />} component={Link} href={`/compose?videoId=${video.id}`} disabled={video.status !== "ready"}>
                Create post
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card>
            <VideoThumb video={video} size="large" />
            {busy && <LinearProgress variant="determinate" value={video.progress ?? 0} />}
          </Card>
          {video.status === "failed" && (
            <Alert
              severity="error"
              action={
                video.source === "drive" &&
                can.upload && (
                  <Button color="inherit" size="small" startIcon={<ReplayIcon />} component={Link} href="/library">
                    Re-import
                  </Button>
                )
              }
            >
              {video.error}
            </Alert>
          )}
          <Typography variant="caption" color="text.secondary" component="p">
            Preview plays from a short-lived presigned R2 link (GET /api/videos/{video.id}/play-url). Mock mode shows a placeholder.
          </Typography>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <Typography variant="subtitle1" className="!mb-4">
              Details
            </Typography>
            <MetadataForm key={video.updatedAt} video={video} allTags={allTags} />
          </Card>
          <Card className="p-5">
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2.5 text-sm">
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
      {videoPosts.length ? (
        <PostsTable posts={videoPosts} showVideo={false} />
      ) : (
        <EmptyState icon={<SendOutlinedIcon sx={{ fontSize: 40 }} />} title="Not posted yet" description="Create a post to publish this video to your linked accounts." />
      )}

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Delete this video?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            The file is removed from R2 and the video disappears from the library. Posts that are already live stay on each platform. Videos with
            scheduled posts can&apos;t be deleted.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              setConfirmDelete(false);
              if (deleteVideo(video.id)) router.push("/library");
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
