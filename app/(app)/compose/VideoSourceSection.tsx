"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ComputerIcon from "@mui/icons-material/Computer";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useRef, useState } from "react";
import { IngestJobRow } from "@/components/library/IngestJobRow";
import { VideoThumb } from "@/components/VideoThumb";
import { DriveButton } from "@/components/DriveButton";
import { detailsComplete, VideoDetailsFields } from "@/components/VideoDetailsFields";
import { useConfig } from "@/lib/client/api";
import type { IngestJob } from "@/lib/client/ingest";
import { formatBytes, formatDuration } from "@/lib/format";
import type { VideoDetails } from "@/lib/schemas";
import type { Video } from "@/lib/types";

export type VideoSource = "computer" | "drive" | "library";

interface Props {
  source: VideoSource;
  onSourceChange: (s: VideoSource) => void;
  saveToLibrary: boolean;
  onSaveToLibraryChange: (v: boolean) => void;
  /** Latest upload/import started from this composer, for the current source. */
  job: IngestJob | undefined;
  /** Name + episode for a new upload/import; they decide the storage path, so they come first. */
  details: VideoDetails;
  onDetailsChange: (d: VideoDetails) => void;
  onUpload: (file: File) => void;
  onPickFromDrive: () => void;
  /** Drop the current upload/import to start over with another file (and other details). */
  onChooseAgain: () => void;
  libraryVideos: Video[] | undefined;
  libraryVideoId: string | null;
  onLibraryVideoChange: (id: string | null) => void;
}

export function VideoSourceSection(props: Props) {
  const { source, job } = props;
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const busy = job?.phase === "transferring";
  const maxBytes = useConfig().data?.maxUploadBytes;
  // Once a file is on its way, its name/episode are fixed; "Choose a different file" starts over.
  const locked = !!job && job.phase !== "failed";
  const ready = detailsComplete(props.details);

  const pickFile = (files: FileList | null) => {
    const file = files?.[0];
    if (file) props.onUpload(file);
  };

  return (
    <div className="space-y-4">
      <ToggleButtonGroup exclusive fullWidth size="small" value={source} onChange={(_, v) => v && props.onSourceChange(v)} disabled={busy}>
        <ToggleButton value="computer" className="!gap-1.5">
          <ComputerIcon fontSize="small" /> Computer
        </ToggleButton>
        <ToggleButton value="drive" className="!gap-1.5">
          <AddToDriveIcon fontSize="small" /> Google Drive
        </ToggleButton>
        <ToggleButton value="library" className="!gap-1.5">
          <VideoLibraryOutlinedIcon fontSize="small" /> Library
        </ToggleButton>
      </ToggleButtonGroup>

      {source !== "library" && <VideoDetailsFields value={props.details} onChange={props.onDetailsChange} disabled={locked} />}

      {source === "computer" && (
        <>
          {!locked && !ready && <Typography variant="caption" color="text.secondary" component="p">Enter the name and episode first: they decide where the video is stored.</Typography>}
          {!locked && ready ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                pickFile(e.dataTransfer.files);
              }}
              onClick={() => fileInput.current?.click()}
              className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                dragOver ? "border-indigo-500 bg-indigo-50" : "border-slate-300 hover:border-indigo-400 hover:bg-slate-50"
              }`}
            >
              <CloudUploadOutlinedIcon sx={{ fontSize: 40 }} className="text-indigo-500" />
              <p className="mt-2 font-semibold">Drop an MP4 here, or click to choose</p>
              <p className="mt-1 text-sm text-slate-500">H.264 + AAC{maxBytes ? ` · up to ${formatBytes(maxBytes)}` : ""} · uploads start right away</p>
            </div>
          ) : null}
          <input
            ref={fileInput}
            type="file"
            accept="video/mp4"
            hidden
            onChange={(e) => {
              pickFile(e.target.files);
              e.target.value = "";
            }}
          />
          {job && <IngestJobRow job={job} />}
          {job && job.phase === "ready" && (
            <Button size="small" onClick={props.onChooseAgain}>
              Choose a different file
            </Button>
          )}
        </>
      )}

      {source === "drive" && (
        <>
          {job && <IngestJobRow job={job} />}
          {job?.phase === "ready" ? (
            <Button size="small" onClick={props.onChooseAgain}>
              Choose a different file
            </Button>
          ) : (
            !busy && <DriveButton label="Choose from Google Drive" onPick={props.onPickFromDrive} returnTo="/compose?source=drive" disabled={!ready} />
          )}
          {!job && (
            <Typography variant="caption" color="text.secondary" component="p">
              {ready
                ? "The app can open only the files you pick. The server copies the file into storage, which can take a minute for large files."
                : "Enter the name and episode first: they decide where the video is stored."}
            </Typography>
          )}
        </>
      )}

      {source === "library" && (
        <Autocomplete
          options={(props.libraryVideos ?? []).filter((v) => v.status === "ready")}
          loading={!props.libraryVideos}
          value={props.libraryVideos?.find((v) => v.id === props.libraryVideoId) ?? null}
          onChange={(_, v) => props.onLibraryVideoChange(v?.id ?? null)}
          getOptionLabel={(v) => v.title}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          noOptionsText="No videos in the library yet"
          renderOption={(optionProps, v) => {
            const { key, ...rest } = optionProps;
            return (
              <li key={key} {...rest} className={`${rest.className} !gap-3`}>
                <VideoThumb video={v} size="compact" className="w-16 shrink-0 rounded" />
                <div className="min-w-0">
                  <div className="truncate text-sm">{v.title}</div>
                  <div className="text-xs text-slate-500">
                    {formatDuration(v.durationSec)} · {formatBytes(v.sizeBytes)} · posted {v.postCount}×
                  </div>
                </div>
              </li>
            );
          }}
          renderInput={(p) => <TextField {...p} label="Choose a library video" />}
        />
      )}

      {source !== "library" && (
        <div className="rounded-xl bg-slate-50 p-3">
          <FormControlLabel
            control={<Switch checked={props.saveToLibrary} onChange={(e) => props.onSaveToLibraryChange(e.target.checked)} />}
            label={<span className="text-sm font-medium">Save this video to the library (Cloudflare R2)</span>}
          />
          <Typography variant="caption" color="text.secondary" component="p" className="pl-12">
            {props.saveToLibrary
              ? "Kept in storage so you can post it again later."
              : "Stored only until the post is published, then deleted automatically (kept up to 7 days if a platform fails, so you can retry)."}
          </Typography>
        </div>
      )}
    </div>
  );
}
