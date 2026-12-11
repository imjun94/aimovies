"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import LinkOffIcon from "@mui/icons-material/LinkOff";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import InputAdornment from "@mui/material/InputAdornment";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { useDriveLinkOutcome } from "@/components/DriveButton";
import { useNotify } from "@/components/providers/ToastProvider";
import { PageHeader } from "@/components/ui";
import { apiFetch, archiveConnectUrl, driveConnectUrl, useDriveArchive, useIntegrations, useSettings } from "@/lib/client/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { UPLOAD_LIMIT_CEILING_BYTES, UPLOAD_LIMIT_FLOOR_BYTES, type UpdateSettingsInput } from "@/lib/schemas";
import type { AppSettings, DriveArchive } from "@/lib/types";

const GB = 1_000_000_000;
const toGb = (bytes: number) => String(Math.round((bytes / GB) * 100) / 100);

export default function SettingsPage() {
  useDriveLinkOutcome();
  return (
    <>
      <PageHeader title="Settings" subtitle="Upload rules for the whole team, and the accounts you've linked." />
      <div className="grid max-w-3xl gap-6">
        <UploadSettings />
        <ArchiveDrive />
        <LinkedServices />
      </div>
    </>
  );
}

function UploadSettings() {
  const notify = useNotify();
  const { mutate } = useSWRConfig();
  const { data: settings, error } = useSettings();
  // null = show the saved value; a string once the user starts typing.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (error) return <Alert severity="error">Couldn&apos;t load settings: {error.message}</Alert>;
  if (!settings) return <Skeleton variant="rounded" height={200} />;

  const value = draft ?? toGb(settings.maxUploadBytes);
  const bytes = Math.round(Number(value) * GB);
  const invalid = !value || !Number.isFinite(bytes) || bytes < UPLOAD_LIMIT_FLOOR_BYTES || bytes > UPLOAD_LIMIT_CEILING_BYTES;
  const unchanged = bytes === settings.maxUploadBytes;

  const save = async () => {
    setSaving(true);
    try {
      const body: UpdateSettingsInput = { maxUploadBytes: bytes };
      const saved = await apiFetch<AppSettings>("/api/settings", { method: "PATCH", body });
      await mutate("/api/settings", saved, { revalidate: false });
      await mutate("/api/config"); // the upload checks read the limit from config
      setDraft(null);
      notify(`Upload limit set to ${toGb(saved.maxUploadBytes)} GB.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Couldn't save settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5">
      <Typography variant="subtitle1" className="!font-semibold">
        Uploads
      </Typography>
      <Typography variant="body2" color="text.secondary" className="!mb-4">
        Applies to everyone, for uploads from a computer and imports from Google Drive.
      </Typography>
      <div className="flex flex-wrap items-start gap-3">
        <TextField
          label="Max video size"
          type="number"
          value={value}
          onChange={(e) => setDraft(e.target.value)}
          error={invalid}
          helperText={invalid ? "Between 0.1 and 5 GB" : "0.1 – 5 GB (5 GB is the largest single upload Cloudflare R2 accepts)"}
          className="w-80"
          slotProps={{ htmlInput: { min: 0.1, max: 5, step: 0.1 }, input: { endAdornment: <InputAdornment position="end">GB</InputAdornment> } }}
        />
        <Button variant="contained" onClick={save} disabled={invalid || unchanged || saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined} className="!mt-2">
          Save
        </Button>
      </div>
      {settings.updatedAt && (
        <Typography variant="caption" color="text.secondary" component="p" className="!mt-2">
          Last changed by {settings.updatedByName ?? "someone"} · {formatDateTime(settings.updatedAt)}
        </Typography>
      )}
    </Card>
  );
}

function LinkedServices() {
  const notify = useNotify();
  const { data, error, mutate } = useIntegrations();
  const [unlinking, setUnlinking] = useState(false);

  const unlink = async () => {
    setUnlinking(true);
    try {
      await apiFetch("/api/integrations/google-drive", { method: "DELETE" });
      await mutate();
      notify("Google Drive unlinked.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Couldn't unlink Google Drive.", "error");
    } finally {
      setUnlinking(false);
    }
  };

  return (
    <Card className="p-5">
      <Typography variant="subtitle1" className="!font-semibold">
        Linked services
      </Typography>
      <Typography variant="body2" color="text.secondary" className="!mb-4">
        Your own accounts. Only you can use what you link here.
      </Typography>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
        <AddToDriveIcon className="text-slate-500" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Google Drive</span>
            {data?.googleDrive && <Chip size="small" color="success" label="Linked" />}
          </div>
          <Typography variant="body2" color="text.secondary">
            {data?.googleDrive
              ? `${data.googleDrive.email || "Google account"} · linked ${formatDate(data.googleDrive.linkedAt)}`
              : "Link once to pick videos from Drive without signing in each time. The app can open only the files you pick."}
          </Typography>
        </div>
        {error ? (
          <Typography variant="body2" color="error">
            Couldn&apos;t load
          </Typography>
        ) : !data ? (
          <Skeleton variant="rounded" width={150} height={36} />
        ) : !data.googleDriveAvailable ? (
          <Chip size="small" label="Not configured on the server" />
        ) : data.googleDrive ? (
          <Button variant="outlined" color="error" onClick={unlink} disabled={unlinking} startIcon={unlinking ? <CircularProgress size={16} /> : <LinkOffIcon />}>
            Unlink
          </Button>
        ) : (
          <Button variant="contained" href={driveConnectUrl("/settings")} startIcon={<AddToDriveIcon />}>
            Link Google Drive
          </Button>
        )}
      </div>
    </Card>
  );
}

function ArchiveDrive() {
  const notify = useNotify();
  const { data, error, mutate } = useDriveArchive();
  const [unlinking, setUnlinking] = useState(false);

  const unlink = async () => {
    setUnlinking(true);
    try {
      await mutate(await apiFetch<DriveArchive>("/api/archive", { method: "DELETE" }), { revalidate: false });
      notify("Archive Drive unlinked. Its files, folder and sheet stay in that Google Drive.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Couldn't unlink the archive Drive.", "error");
    } finally {
      setUnlinking(false);
    }
  };

  return (
    <Card className="p-5">
      <Typography variant="subtitle1" className="!font-semibold">
        Drive archive
      </Typography>
      <Typography variant="body2" color="text.secondary" className="!mb-4">
        One Google account for the whole team. The Drive archive page uploads videos into it and logs each one in a Google Sheet.
      </Typography>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
        <AddToDriveIcon className="text-slate-500" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Team Google Drive</span>
            {data?.account && <Chip size="small" color="success" label="Linked" />}
          </div>
          <Typography variant="body2" color="text.secondary">
            {data?.account
              ? `${data.account.email || "Google account"} · linked ${formatDate(data.account.linkedAt)}${data.account.linkedByName ? ` by ${data.account.linkedByName}` : ""}`
              : "Link the account that should hold the videos, e.g. the one with the Google One storage plan. The app sees only the files it creates."}
          </Typography>
          {data?.account && (
            <div className="mt-1 flex flex-wrap gap-3 text-sm">
              {data.folderUrl && (
                <a href={data.folderUrl} target="_blank" rel="noopener" className="text-brand hover:underline">
                  Open folder
                </a>
              )}
              {data.sheetUrl && (
                <a href={data.sheetUrl} target="_blank" rel="noopener" className="text-brand hover:underline">
                  Open log sheet
                </a>
              )}
              {!data.folderUrl && <span className="text-amber-700">The folder and sheet are created with the first upload.</span>}
            </div>
          )}
        </div>
        {error ? (
          <Typography variant="body2" color="error">
            Couldn&apos;t load
          </Typography>
        ) : !data ? (
          <Skeleton variant="rounded" width={150} height={36} />
        ) : !data.available ? (
          <Chip size="small" label="Not configured on the server" />
        ) : data.account ? (
          <div className="flex gap-2">
            <Button variant="outlined" href={archiveConnectUrl("/settings")}>
              Change
            </Button>
            <Button variant="outlined" color="error" onClick={unlink} disabled={unlinking} startIcon={unlinking ? <CircularProgress size={16} /> : <LinkOffIcon />}>
              Unlink
            </Button>
          </div>
        ) : (
          <Button variant="contained" href={archiveConnectUrl("/settings")} startIcon={<AddToDriveIcon />}>
            Link account
          </Button>
        )}
      </div>
    </Card>
  );
}
