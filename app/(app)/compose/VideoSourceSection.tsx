"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ComputerIcon from "@mui/icons-material/Computer";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";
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
import { useNotify } from "@/components/providers/ToastProvider";
import { IngestJobRow } from "@/components/library/IngestJobRow";
import { VideoThumb } from "@/components/VideoThumb";
import { DriveButton } from "@/components/DriveButton";
import { detailsComplete, VideoDetailsFields } from "@/components/VideoDetailsFields";
import { useConfig } from "@/lib/client/api";
import { pickDriveVideo, type PickedDriveFile } from "@/lib/client/drive-picker";
import { validateVideoFile, type IngestJob } from "@/lib/client/ingest";
import { formatBytes, formatDuration } from "@/lib/format";
import { DEFAULT_MAX_UPLOAD_BYTES, type VideoDetails } from "@/lib/schemas";
import type { Video } from "@/lib/types";

export type VideoSource = "computer" | "drive" | "library";

interface Props {
  source: VideoSource;
  onSourceChange: (s: VideoSource) => void;
  saveToLibrary: boolean;
  onSaveToLibraryChange: (v: boolean) => void;
  /** Latest upload/import started from this composer, for the current source. */
  job: IngestJob | undefined;
  /** Name + episode for a new upload/import; they decide the storage path, so the transfer waits for them. */
  details: VideoDetails;
  onDetailsChange: (d: VideoDetails) => void;
  onUpload: (file: File) => void;
  onImportDrive: (file: PickedDriveFile) => void;
  /** Drop the current upload/import to start over with another file (and other details). */
  onChooseAgain: () => void;
  libraryVideos: Video[] | undefined;
  libraryVideoId: string | null;
  onLibraryVideoChange: (id: string | null) => void;
}

/** A file chosen before the name and episode were filled in; the transfer starts with "Start upload". */
type Chosen = { source: "computer"; file: File } | { source: "drive"; file: PickedDriveFile };

export function VideoSourceSection(props: Props) {
  const { source, job } = props;
  const notify = useNotify();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const busy = job?.phase === "transferring";
  const maxBytes = useConfig().data?.maxUploadBytes;
  // Once a file is on its way, its name/episode are fixed; "Chọn file khác" starts over.
  const locked = !!job && job.phase !== "failed";
  const ready = detailsComplete(props.details);
  const waiting = chosen?.source === source && !locked ? chosen : null;

  const start = (c: Chosen) => {
    setChosen(null);
    if (c.source === "computer") props.onUpload(c.file);
    else props.onImportDrive(c.file);
  };

  /** Starts right away when name and episode are filled in; otherwise holds the file until they are. */
  const choose = (c: Chosen) => (ready ? start(c) : setChosen(c));

  const pickFile = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const invalid = validateVideoFile(file, maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES);
    if (invalid) notify(invalid, "error");
    else choose({ source: "computer", file });
  };

  const pickFromDrive = async () => {
    try {
      const file = await pickDriveVideo();
      if (file) choose({ source: "drive", file });
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không mở được Google Drive.", "error");
    }
  };

  const waitingCard = waiting && (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
      <div className="flex items-center gap-3">
        {waiting.source === "drive" ? <AddToDriveIcon className="text-emerald-600" /> : <MovieOutlinedIcon className="text-slate-500" />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{waiting.file.name}</div>
          <div className="text-xs text-slate-500">
            {waiting.source === "computer" ? `${formatBytes(waiting.file.size)} · ` : ""}
            {ready ? "Sẵn sàng tải lên" : "Nhập thể loại, tên phim và tập để bắt đầu tải lên"}
          </div>
        </div>
        <Button size="small" onClick={() => setChosen(null)}>
          Đổi file
        </Button>
        <Button size="small" variant="contained" disabled={!ready} onClick={() => start(waiting)}>
          Bắt đầu tải lên
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <ToggleButtonGroup exclusive fullWidth size="small" value={source} onChange={(_, v) => v && props.onSourceChange(v)} disabled={busy}>
        <ToggleButton value="computer" className="!gap-1.5">
          <ComputerIcon fontSize="small" /> Máy tính
        </ToggleButton>
        <ToggleButton value="drive" className="!gap-1.5">
          <AddToDriveIcon fontSize="small" /> Google Drive
        </ToggleButton>
        <ToggleButton value="library" className="!gap-1.5">
          <VideoLibraryOutlinedIcon fontSize="small" /> Thư viện
        </ToggleButton>
      </ToggleButtonGroup>

      {source !== "library" && <VideoDetailsFields value={props.details} onChange={props.onDetailsChange} disabled={locked} />}
      {source !== "library" && !locked && (
        <Typography variant="caption" color="text.secondary" component="p" className="!-mt-2">
          Thể loại, tên phim và tập quyết định nơi lưu video (videos/&lt;thể loại&gt;/&lt;tên phim&gt;/). Bạn có thể chọn file trước rồi điền sau.
        </Typography>
      )}

      {source === "computer" && (
        <>
          {waitingCard}
          {!locked && !waiting ? (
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
              <p className="mt-2 font-semibold">Thả file MP4 vào đây, hoặc bấm để chọn</p>
              <p className="mt-1 text-sm text-slate-500">H.264 + AAC{maxBytes ? ` · tối đa ${formatBytes(maxBytes)}` : ""} · tải lên bắt đầu ngay</p>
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
              Chọn file khác
            </Button>
          )}
        </>
      )}

      {source === "drive" && (
        <>
          {job && <IngestJobRow job={job} />}
          {job?.phase === "ready" ? (
            <Button size="small" onClick={props.onChooseAgain}>
              Chọn file khác
            </Button>
          ) : (
            !busy && (waitingCard || <DriveButton label="Chọn từ Google Drive" onPick={() => void pickFromDrive()} returnTo="/compose?source=drive" />)
          )}
          {!job && !waiting && (
            <Typography variant="caption" color="text.secondary" component="p">
              App chỉ mở được những file bạn chọn. Máy chủ sẽ sao chép file vào kho lưu trữ, file lớn có thể mất khoảng một phút.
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
          noOptionsText="Thư viện chưa có video nào"
          renderOption={(optionProps, v) => {
            const { key, ...rest } = optionProps;
            return (
              <li key={key} {...rest} className={`${rest.className} !gap-3`}>
                <VideoThumb video={v} size="compact" className="w-16 shrink-0 rounded" />
                <div className="min-w-0">
                  <div className="truncate text-sm">{v.title}</div>
                  <div className="text-xs text-slate-500">
                    {formatDuration(v.durationSec)} · {formatBytes(v.sizeBytes)} · đã đăng {v.postCount} lần
                  </div>
                </div>
              </li>
            );
          }}
          renderInput={(p) => <TextField {...p} label="Chọn video từ thư viện" />}
        />
      )}

      {source !== "library" && (
        <div className="rounded-xl bg-slate-50 p-3">
          <FormControlLabel
            control={<Switch checked={props.saveToLibrary} onChange={(e) => props.onSaveToLibraryChange(e.target.checked)} />}
            label={<span className="text-sm font-medium">Lưu video này vào thư viện (Cloudflare R2)</span>}
          />
          <Typography variant="caption" color="text.secondary" component="p" className="pl-12">
            {props.saveToLibrary
              ? "Được giữ trong kho để bạn đăng lại sau."
              : "Chỉ lưu đến khi bài được đăng, sau đó tự động xoá (giữ tối đa 7 ngày nếu có nền tảng thất bại, để bạn thử lại)."}
          </Typography>
        </div>
      )}
    </div>
  );
}
