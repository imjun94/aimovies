"use client";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMemo, useRef, useState } from "react";
import { CreatableSelect } from "@/components/CreatableSelect";
import { detailsComplete, EMPTY_DETAILS, VideoDetailsFields } from "@/components/VideoDetailsFields";
import { useNotify } from "@/components/providers/ToastProvider";
import { useArchiveVideos } from "@/lib/client/api";
import type { ArchiveDetails } from "@/lib/client/archive-upload";
import { formatBytes } from "@/lib/format";

const EMPTY: ArchiveDetails = { ...EMPTY_DETAILS, genre: "", description: "" };

/**
 * One video for the Drive archive: the file from the computer plus name, episode and description
 * (they go into Drive and the log sheet), in any order. The upload runs on the page, so the
 * dialog closes as soon as it starts.
 */
export function ArchiveUploadDialog({ open, onClose, onUpload }: { open: boolean; onClose: () => void; onUpload: (file: File, details: ArchiveDetails) => void }) {
  const notify = useNotify();
  const [details, setDetails] = useState<ArchiveDetails>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { data: archived } = useArchiveVideos();
  const genres = useMemo(() => [...new Set((archived ?? []).map((v) => v.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [archived]);
  const ready = !!file && !!details.genre.trim() && detailsComplete(details) && details.description.length <= 5000;

  /** Picking a series that's already in the archive fills in its genre if none is chosen yet. */
  const changeDetails = (next: { name: string; episode: string }) => {
    const genre = details.genre || archived?.find((v) => v.name === next.name && v.genre)?.genre || "";
    setDetails({ ...details, ...next, genre });
  };

  const choose = (files: FileList | null) => {
    const picked = files?.[0];
    if (!picked) return;
    if (!picked.type.startsWith("video/")) notify(`“${picked.name}” không phải file video.`, "error");
    else setFile(picked);
  };

  const upload = () => {
    if (!file) return;
    onUpload(file, { genre: details.genre.trim(), name: details.name.trim(), episode: details.episode.trim(), description: details.description.trim() });
    setFile(null);
    setDetails(EMPTY);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Tải lên Kho Drive</DialogTitle>
      <DialogContent className="space-y-3 !pt-2">
        {file ? (
          <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
            <MovieOutlinedIcon className="text-slate-500" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{file.name}</div>
              <div className="text-xs text-slate-500">{formatBytes(file.size)}</div>
            </div>
            <Button size="small" onClick={() => fileInput.current?.click()}>
              Đổi file
            </Button>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInput.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              choose(e.dataTransfer.files);
            }}
            className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-6 text-center transition-colors ${
              dragOver ? "border-indigo-500 bg-indigo-50" : "border-slate-300 hover:border-indigo-400 hover:bg-slate-50"
            }`}
          >
            <CloudUploadOutlinedIcon sx={{ fontSize: 36 }} className="text-indigo-500" />
            <p className="mt-2 font-semibold">Kéo thả video vào đây, hoặc bấm để chọn từ máy</p>
            <p className="mt-1 text-sm text-slate-500">Mọi định dạng video · không giới hạn dung lượng</p>
          </div>
        )}
        <CreatableSelect label="Thể loại" required placeholder="VD: Du lịch" options={genres} value={details.genre} onChange={(genre) => setDetails({ ...details, genre })} maxLength={50} />
        <VideoDetailsFields value={details} onChange={changeDetails} />
        <TextField
          label="Mô tả"
          placeholder="Nội dung chính của tập phim"
          value={details.description}
          onChange={(e) => setDetails({ ...details, description: e.target.value })}
          multiline
          minRows={3}
          maxRows={8}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 5000 } }}
        />
        <Typography variant="caption" color="text.secondary" component="p">
          Lưu thành GU Team Videos/&lt;tên phim&gt;/&lt;tập&gt; trong Google Drive của team, và ghi thành một dòng trong sheet.
        </Typography>
        <input
          ref={fileInput}
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => {
            choose(e.target.files);
            e.target.value = "";
          }}
        />
      </DialogContent>
      <DialogActions className="!px-6 !pb-5">
        <Button onClick={onClose} className="!mr-auto">
          Huỷ
        </Button>
        <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} disabled={!ready} onClick={upload}>
          Tải lên
        </Button>
      </DialogActions>
    </Dialog>
  );
}
