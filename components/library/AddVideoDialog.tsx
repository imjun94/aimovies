"use client";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import { useRef, useState } from "react";
import { DriveButton } from "@/components/DriveButton";
import { detailsComplete, EMPTY_DETAILS, VideoDetailsFields } from "@/components/VideoDetailsFields";
import { useConfig } from "@/lib/client/api";
import { formatBytes } from "@/lib/format";
import type { VideoDetails } from "@/lib/schemas";

/**
 * Add one video to the Library: name + episode first (they decide the storage folder and file
 * name), then the file from the computer or Google Drive. The transfer runs on the page.
 */
export function AddVideoDialog({ open, onClose, onUpload, onPickFromDrive }: { open: boolean; onClose: () => void; onUpload: (file: File, details: VideoDetails) => void; onPickFromDrive: (details: VideoDetails) => void }) {
  const [details, setDetails] = useState<VideoDetails>(EMPTY_DETAILS);
  const fileInput = useRef<HTMLInputElement>(null);
  const maxBytes = useConfig().data?.maxUploadBytes;
  const ready = detailsComplete(details);
  const trimmed = { name: details.name.trim(), episode: details.episode.trim() };

  const finish = () => {
    setDetails(EMPTY_DETAILS);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Add a video</DialogTitle>
      <DialogContent className="space-y-3 !pt-2">
        <VideoDetailsFields value={details} onChange={setDetails} autoFocus />
        <Typography variant="caption" color="text.secondary" component="p">
          Stored as videos/&lt;name&gt;/&lt;episode&gt;.mp4 · MP4 only{maxBytes ? ` · up to ${formatBytes(maxBytes)}` : ""}
        </Typography>
        <input
          ref={fileInput}
          type="file"
          accept="video/mp4"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            onUpload(file, trimmed);
            finish();
          }}
        />
      </DialogContent>
      <DialogActions className="!px-6 !pb-5">
        <Button onClick={onClose} className="!mr-auto">
          Cancel
        </Button>
        <DriveButton
          label="From Google Drive"
          returnTo="/library"
          disabled={!ready}
          onPick={() => {
            onPickFromDrive(trimmed);
            finish();
          }}
        />
        <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} disabled={!ready} onClick={() => fileInput.current?.click()}>
          From computer
        </Button>
      </DialogActions>
    </Dialog>
  );
}
