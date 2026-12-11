"use client";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState } from "react";
import { detailsComplete, EMPTY_DETAILS, trimDetails, VideoDetailsFields } from "@/components/VideoDetailsFields";
import { useNotify } from "@/components/providers/ToastProvider";
import type { ArchiveDetails } from "@/lib/client/archive-upload";
import { formatBytes } from "@/lib/format";
import { COVER_ACCEPT, isCoverType, MAX_COVER_BYTES } from "@/lib/schemas";

const EMPTY: ArchiveDetails = { ...EMPTY_DETAILS, description: "" };

/** Optional cover image: a thumbnail of the pick, or a button to choose one. */
function CoverPicker({ cover, onChange }: { cover: File | null; onChange: (cover: File | null) => void }) {
  const notify = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!cover) return;
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result as string);
    reader.readAsDataURL(cover);
    return () => reader.abort();
  }, [cover]);

  const choose = (picked: File | undefined) => {
    if (!picked) return;
    if (!isCoverType(picked.type)) notify(`“${picked.name}” không phải ảnh JPG, PNG hoặc WebP.`, "error");
    else if (picked.size > MAX_COVER_BYTES) notify("Ảnh bìa tối đa 20 MB.", "error");
    else onChange(picked);
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
      <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
        {cover && preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL, nothing to optimize
          <img src={preview} alt="Ảnh bìa đã chọn" className="h-full w-full object-cover" />
        ) : (
          <ImageOutlinedIcon className="text-slate-400" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Ảnh bìa</div>
        <div className="truncate text-xs text-slate-500">{cover ? `${cover.name} · ${formatBytes(cover.size)}` : "Không bắt buộc · JPG, PNG, WebP, tối đa 20 MB"}</div>
      </div>
      {cover && (
        <Button size="small" color="inherit" onClick={() => onChange(null)}>
          Bỏ
        </Button>
      )}
      <Button size="small" onClick={() => input.current?.click()}>
        {cover ? "Đổi ảnh" : "Chọn ảnh"}
      </Button>
      <input
        ref={input}
        type="file"
        accept={COVER_ACCEPT}
        hidden
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/**
 * One video for the Drive archive: the file from the computer, an optional cover, plus genre, name,
 * episode and description (they go into Drive and the log sheet), in any order. The upload runs on the page, so the
 * dialog closes as soon as it starts.
 */
export function ArchiveUploadDialog({ open, onClose, onUpload }: { open: boolean; onClose: () => void; onUpload: (file: File, cover: File | null, details: ArchiveDetails) => void }) {
  const notify = useNotify();
  const [details, setDetails] = useState<ArchiveDetails>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = !!file && detailsComplete(details) && details.description.length <= 5000;

  const choose = (files: FileList | null) => {
    const picked = files?.[0];
    if (!picked) return;
    if (!picked.type.startsWith("video/")) notify(`“${picked.name}” không phải file video.`, "error");
    else setFile(picked);
  };

  const upload = () => {
    if (!file) return;
    onUpload(file, cover, { ...trimDetails(details), description: details.description.trim() });
    setFile(null);
    setCover(null);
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
        <CoverPicker cover={cover} onChange={setCover} />
        <VideoDetailsFields value={details} onChange={(d) => setDetails({ ...details, ...d })} />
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
          Video và ảnh bìa được lưu vào thư mục GU Team Videos/&lt;thể loại&gt;/&lt;tên phim&gt;/&lt;tập&gt; trong Google Drive của team, và ghi thành một dòng trong sheet.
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
