"use client";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import { useRef, useState } from "react";
import { useStore } from "@/components/store/MockStore";
import { formatBytes, formatDuration } from "@/lib/format";

const MAX_BYTES = 4_000_000_000; // §11.5

interface Picked {
  file: File;
  durationSec: number | null;
  error: string | null;
}

/** Reads duration in the browser from the <video> element's metadata (§5.3). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(el.duration) ? el.duration : null);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    el.src = url;
  });
}

export function UploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { uploadFiles } = useStore();
  const [picked, setPicked] = useState<Picked[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    const next = await Promise.all(
      Array.from(list).map(async (file) => {
        const error =
          file.type !== "video/mp4" ? "Only MP4 (H.264 + AAC) is supported" : file.size > MAX_BYTES ? "File is larger than 4 GB" : null;
        return { file, error, durationSec: error ? null : await readDuration(file) };
      }),
    );
    setPicked((p) => [...p, ...next]);
  };

  const valid = picked.filter((p) => !p.error);

  const close = () => {
    setPicked([]);
    onClose();
  };

  const submit = () => {
    uploadFiles(valid.map((p) => ({ name: p.file.name, sizeBytes: p.file.size, durationSec: p.durationSec })));
    close();
  };

  const addDemoFiles = () =>
    uploadFiles([
      { name: "banh-cuon-sang-som.mp4", sizeBytes: 74_000_000, durationSec: 41 },
      { name: "mi-quang-da-nang.mp4", sizeBytes: 156_000_000, durationSec: 63 },
    ]);

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>Upload videos</DialogTitle>
      <DialogContent>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragOver ? "border-indigo-500 bg-indigo-50" : "border-slate-300 hover:border-indigo-400 hover:bg-slate-50"
          }`}
        >
          <CloudUploadOutlinedIcon sx={{ fontSize: 44 }} className="text-indigo-500" />
          <p className="mt-2 font-semibold">Drop MP4 files here, or click to choose</p>
          <p className="mt-1 text-sm text-slate-500">H.264 video + AAC audio · up to 4 GB each · uploads go straight to R2</p>
          <input ref={inputRef} type="file" accept="video/mp4" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        </div>

        {picked.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {picked.map((p, i) => (
              <li key={i} className="flex items-center gap-3 px-3 py-2">
                <MovieOutlinedIcon className={p.error ? "text-red-500" : "text-slate-400"} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.file.name}</div>
                  <div className={`text-xs ${p.error ? "text-red-600" : "text-slate-500"}`}>
                    {p.error ?? `${formatBytes(p.file.size)} · ${formatDuration(p.durationSec)}`}
                  </div>
                </div>
                <IconButton size="small" onClick={() => setPicked((ps) => ps.filter((_, j) => j !== i))} aria-label="Remove">
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}

        <Alert severity="info" variant="outlined" className="!mt-4">
          No real files handy?{" "}
          <button
            type="button"
            className="font-semibold text-indigo-600 hover:underline"
            onClick={() => {
              addDemoFiles();
              close();
            }}
          >
            Simulate 2 demo uploads
          </button>
        </Alert>
      </DialogContent>
      <DialogActions className="!px-6 !pb-4">
        <Button onClick={close}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={valid.length === 0}>
          Upload {valid.length > 0 ? `${valid.length} file${valid.length > 1 ? "s" : ""}` : ""}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
