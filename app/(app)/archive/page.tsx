"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import { useMemo, useState } from "react";
import { ArchiveUploadDialog } from "@/components/archive/ArchiveUploadDialog";
import { useDriveLinkOutcome } from "@/components/DriveButton";
import { useNotify } from "@/components/providers/ToastProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { apiFetch, archiveConnectUrl, useArchiveVideos, useDriveArchive } from "@/lib/client/api";
import { useArchiveUploads, type ArchiveUploadJob } from "@/lib/client/archive-upload";
import { formatBytes, formatDateTime } from "@/lib/format";
import type { ArchiveVideo } from "@/lib/types";

/** An upload still unfinished after this long was abandoned (tab closed mid-upload). */
const INTERRUPTED_AFTER_MS = 6 * 60 * 60 * 1000;

export default function ArchivePage() {
  useDriveLinkOutcome();
  const notify = useNotify();
  const { data: archive, error: archiveError } = useDriveArchive();
  const { data: videos, error, isLoading, mutate } = useArchiveVideos();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");

  const { jobs, upload, dismiss } = useArchiveUploads({
    onDone: (video) => {
      notify(video.inSheet ? `“${video.title}” is in Google Drive and the sheet` : `“${video.title}” is in Google Drive, but adding it to the sheet failed`, video.inSheet ? "success" : "warning");
      void mutate();
    },
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (videos ?? []).filter((v) => !q || [v.name, v.episode, v.description].some((t) => t.toLowerCase().includes(q)));
  }, [videos, query]);

  const linked = !!archive?.account;

  return (
    <>
      <PageHeader
        title="Drive archive"
        subtitle="Videos kept in the team's Google Drive. Every upload is logged in the Google Sheet, with its Video ID."
        actions={
          <>
            {archive?.sheetUrl && (
              <Button variant="outlined" href={archive.sheetUrl} target="_blank" rel="noopener" startIcon={<TableChartOutlinedIcon />}>
                Open sheet
              </Button>
            )}
            {archive?.folderUrl && (
              <Button variant="outlined" href={archive.folderUrl} target="_blank" rel="noopener" startIcon={<FolderOutlinedIcon />}>
                Open folder
              </Button>
            )}
            <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} onClick={() => setAdding(true)} disabled={!linked}>
              Upload video
            </Button>
          </>
        }
      />

      <ArchiveUploadDialog open={adding} onClose={() => setAdding(false)} onUpload={(file, details) => void upload(file, details)} />

      {archiveError ? (
        <Alert severity="error" className="!mb-6">
          Couldn&apos;t load the archive settings: {archiveError.message}
        </Alert>
      ) : archive && !archive.available ? (
        <Alert severity="info" className="!mb-6">
          Google Drive isn&apos;t configured on the server yet (GOOGLE_OAUTH_CLIENT_ID / _SECRET, TOKEN_ENCRYPTION_KEY).
        </Alert>
      ) : archive && !linked ? (
        <Alert
          severity="info"
          className="!mb-6"
          action={
            <Button color="inherit" size="small" href={archiveConnectUrl("/archive")} startIcon={<AddToDriveIcon />}>
              Link
            </Button>
          }
        >
          Link the Google account that holds the team&apos;s videos. It&apos;s linked once for everyone; the app creates a “GU Team Videos” folder and log sheet in it.
        </Alert>
      ) : null}

      {jobs.length > 0 && (
        <div className="mb-6 grid gap-2 md:grid-cols-2">
          {jobs.map((job) => (
            <UploadRow key={job.key} job={job} onDismiss={() => dismiss(job.key)} />
          ))}
        </div>
      )}

      {(videos?.length ?? 0) > 0 && (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3">
          <TextField
            placeholder="Search name, episode or description"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full md:w-96"
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
          />
        </div>
      )}

      {error ? (
        <Alert severity="error">{error.message}</Alert>
      ) : isLoading ? (
        <Skeleton variant="rounded" height={240} />
      ) : videos?.length === 0 ? (
        <EmptyState
          icon={<AddToDriveIcon sx={{ fontSize: 48 }} />}
          title="No videos in the archive yet"
          description="Upload a video with its name, episode and description. It goes to Google Drive and gets a row in the sheet."
          action={
            linked && (
              <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} onClick={() => setAdding(true)}>
                Upload a video
              </Button>
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<SearchIcon sx={{ fontSize: 48 }} />} title="No videos match" action={<Button onClick={() => setQuery("")}>Clear search</Button>} />
      ) : (
        <ArchiveTable videos={filtered} onChanged={() => void mutate()} />
      )}
    </>
  );
}

function UploadRow({ job, onDismiss }: { job: ArchiveUploadJob; onDismiss: () => void }) {
  const active = job.phase === "uploading" || job.phase === "finishing";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <AddToDriveIcon className="text-emerald-600" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{job.title}</span>
          {job.phase === "done" && <CheckCircleIcon sx={{ fontSize: 16 }} className="text-emerald-600" />}
          {job.phase === "failed" && <ErrorOutlineIcon sx={{ fontSize: 16 }} className="text-red-600" />}
        </div>
        {active && (
          <div className="mt-1.5 flex items-center gap-2">
            <LinearProgress className="flex-1" variant={job.phase === "finishing" ? "indeterminate" : "determinate"} value={job.progress} />
            <span className="w-32 text-right text-xs text-slate-500">{job.phase === "finishing" ? "Adding to sheet…" : `${job.progress}% uploaded`}</span>
          </div>
        )}
        {job.phase === "done" && <div className="text-xs text-slate-500">{job.video?.inSheet ? "In Google Drive · logged in the sheet" : "In Google Drive · not in the sheet yet"}</div>}
        {job.phase === "failed" && <div className="text-xs text-red-600">{job.error}</div>}
      </div>
      {!active && (
        <IconButton size="small" onClick={onDismiss} aria-label="Dismiss">
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </div>
  );
}

function ArchiveTable({ videos, onChanged }: { videos: ArchiveVideo[]; onChanged: () => void }) {
  const notify = useNotify();
  const [busy, setBusy] = useState<string | null>(null);
  // Page-load time is precise enough for a 6-hour cut-off.
  const [loadedAt] = useState(() => Date.now());

  const act = async (id: string, run: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await run();
      notify(done);
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Something went wrong.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>Episode</TableCell>
            <TableCell>Description</TableCell>
            <TableCell align="right">Size</TableCell>
            <TableCell>Uploaded</TableCell>
            <TableCell>Status</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {videos.map((v) => {
            const interrupted = v.status === "uploading" && loadedAt - new Date(v.createdAt).getTime() > INTERRUPTED_AFTER_MS;
            return (
              <TableRow key={v.id} hover>
                <TableCell className="!font-medium">{v.name}</TableCell>
                <TableCell>{v.episode}</TableCell>
                <TableCell className="max-w-xs">
                  <Tooltip title={v.description} placement="bottom-start">
                    <span className="line-clamp-2 text-slate-600">{v.description || "—"}</span>
                  </Tooltip>
                </TableCell>
                <TableCell align="right" className="whitespace-nowrap">
                  {formatBytes(v.sizeBytes)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div>{formatDateTime(v.createdAt)}</div>
                  <div className="text-xs text-slate-500">{v.createdByName}</div>
                </TableCell>
                <TableCell>
                  {v.status === "ready" ? (
                    v.inSheet ? (
                      <Chip size="small" color="success" variant="outlined" label="In Drive & sheet" />
                    ) : (
                      <Button size="small" color="warning" disabled={busy === v.id} onClick={() => act(v.id, () => apiFetch(`/api/archive/videos/${v.id}/complete`, { method: "POST" }), "Added to the sheet.")}>
                        Add to sheet
                      </Button>
                    )
                  ) : interrupted ? (
                    <Chip size="small" color="error" variant="outlined" label="Interrupted" />
                  ) : (
                    <Chip size="small" color="info" variant="outlined" label="Uploading" />
                  )}
                </TableCell>
                <TableCell align="right" className="whitespace-nowrap">
                  {v.driveUrl && (
                    <Tooltip title="Open in Google Drive">
                      <IconButton size="small" href={v.driveUrl} target="_blank" rel="noopener">
                        <OpenInNewIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {interrupted && (
                    <Tooltip title="Remove (nothing reached Drive)">
                      <IconButton size="small" disabled={busy === v.id} onClick={() => act(v.id, () => apiFetch(`/api/archive/videos/${v.id}`, { method: "DELETE" }), "Removed.")}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
