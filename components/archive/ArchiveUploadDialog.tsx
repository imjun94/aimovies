"use client";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRef, useState } from "react";
import { detailsComplete, EMPTY_DETAILS, VideoDetailsFields } from "@/components/VideoDetailsFields";
import type { ArchiveDetails } from "@/lib/client/archive-upload";

const EMPTY: ArchiveDetails = { ...EMPTY_DETAILS, description: "" };

/**
 * One video for the Drive archive: name, episode and description first (they go into Drive and
 * the log sheet), then the file. The upload runs on the page, so the dialog closes right away.
 */
export function ArchiveUploadDialog({ open, onClose, onUpload }: { open: boolean; onClose: () => void; onUpload: (file: File, details: ArchiveDetails) => void }) {
  const [details, setDetails] = useState<ArchiveDetails>(EMPTY);
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = detailsComplete(details) && details.description.length <= 5000;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Upload to the Drive archive</DialogTitle>
      <DialogContent className="space-y-3 !pt-2">
        <VideoDetailsFields value={details} onChange={(d) => setDetails({ ...details, ...d })} autoFocus />
        <TextField
          label="Description"
          placeholder="What the episode is about"
          value={details.description}
          onChange={(e) => setDetails({ ...details, description: e.target.value })}
          multiline
          minRows={3}
          maxRows={8}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 5000 } }}
        />
        <Typography variant="caption" color="text.secondary" component="p">
          Saved as GU Team Videos/&lt;name&gt;/&lt;episode&gt; in the team&apos;s Google Drive, and logged as a row in the sheet.
        </Typography>
        <input
          ref={fileInput}
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            onUpload(file, { name: details.name.trim(), episode: details.episode.trim(), description: details.description.trim() });
            setDetails(EMPTY);
            onClose();
          }}
        />
      </DialogContent>
      <DialogActions className="!px-6 !pb-5">
        <Button onClick={onClose} className="!mr-auto">
          Cancel
        </Button>
        <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} disabled={!ready} onClick={() => fileInput.current?.click()}>
          Choose video & upload
        </Button>
      </DialogActions>
    </Dialog>
  );
}
