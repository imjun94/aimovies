"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import LinearProgress from "@mui/material/LinearProgress";
import { useEffect, useState } from "react";
import { useStore } from "@/components/store/MockStore";
import { formatBytes, formatDate } from "@/lib/format";
import { mockDriveFiles } from "@/lib/mock-data";

/** Mounted fresh each time the dialog opens, so state starts clean. */
function PickerBody({ onClose }: { onClose: () => void }) {
  const { importDriveFiles } = useStore();
  const [authorizing, setAuthorizing] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setAuthorizing(false), 900);
    return () => clearTimeout(t);
  }, []);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const submit = () => {
    importDriveFiles(mockDriveFiles.filter((f) => selected.includes(f.id)));
    onClose();
  };

  return (
    <>
      <DialogContent>
        {authorizing ? (
          <div className="py-10 text-center">
            <LockOutlinedIcon className="text-slate-400" />
            <p className="mt-2 text-sm font-medium">Requesting Drive access…</p>
            <p className="mt-1 text-xs text-slate-500">
              Scope <code className="rounded bg-slate-100 px-1">drive.file</code>: the app can only open the files you pick.
            </p>
            <LinearProgress className="mx-auto mt-4 max-w-xs" />
          </div>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {mockDriveFiles.map((f) => (
                <li key={f.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-2 py-1.5 hover:bg-slate-50">
                    <Checkbox checked={selected.includes(f.id)} onChange={() => toggle(f.id)} size="small" />
                    <MovieOutlinedIcon className="text-slate-400" fontSize="small" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{f.name}</div>
                      <div className="text-xs text-slate-500">
                        {formatBytes(f.sizeBytes)} · modified {formatDate(f.modifiedAt)}
                        {f.mimeType !== "video/mp4" && <span className="ml-1 text-amber-600">· not MP4</span>}
                      </div>
                    </div>
                  </label>
                </li>
              ))}
            </ul>
            <Alert severity="info" variant="outlined" className="!mt-4">
              Each file is copied from Drive into R2 by the server, one request per file. You can leave this page while it runs.
            </Alert>
          </>
        )}
      </DialogContent>
      <DialogActions className="!px-6 !pb-4">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={authorizing || selected.length === 0}>
          Import {selected.length > 0 ? selected.length : ""}
        </Button>
      </DialogActions>
    </>
  );
}

/** Mock of the Google Picker step (§6.3). The real Picker is Google's own UI. */
export function DriveImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle className="flex items-center gap-2">
        <AddToDriveIcon className="text-emerald-600" /> Import from Google Drive
      </DialogTitle>
      {open && <PickerBody onClose={onClose} />}
    </Dialog>
  );
}
