"use client";

import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useState, type ReactNode } from "react";
import { useNotify } from "@/components/providers/ToastProvider";

/** "Xoá …?" confirmation that runs the delete, shows errors as a toast and closes when done. */
export function ConfirmDeleteDialog({ open, title, children, onClose, onConfirm }: { open: boolean; title: string; children: ReactNode; onClose: () => void; onConfirm: () => Promise<void> }) {
  const notify = useNotify();
  const [deleting, setDeleting] = useState(false);

  const confirm = async () => {
    setDeleting(true);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không xoá được.", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !deleting && onClose()} onClick={(e) => e.stopPropagation()}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText component="div">{children}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={deleting}>
          Huỷ
        </Button>
        <Button color="error" variant="contained" onClick={confirm} disabled={deleting} startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : undefined}>
          Xoá
        </Button>
      </DialogActions>
    </Dialog>
  );
}
