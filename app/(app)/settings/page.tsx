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
      <PageHeader title="Cài đặt" subtitle="Quy định tải lên cho cả team, và các tài khoản bạn đã liên kết." />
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

  if (error) return <Alert severity="error">Không tải được cài đặt: {error.message}</Alert>;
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
      notify(`Đã đặt giới hạn tải lên là ${toGb(saved.maxUploadBytes)} GB.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không lưu được cài đặt.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5">
      <Typography variant="subtitle1" className="!font-semibold">
        Tải lên
      </Typography>
      <Typography variant="body2" color="text.secondary" className="!mb-4">
        Áp dụng cho mọi người, khi tải lên từ máy tính và khi nhập từ Google Drive.
      </Typography>
      <div className="flex flex-wrap items-start gap-3">
        <TextField
          label="Dung lượng video tối đa"
          type="number"
          value={value}
          onChange={(e) => setDraft(e.target.value)}
          error={invalid}
          helperText={invalid ? "Từ 0,1 đến 5 GB" : "0,1 – 5 GB (5 GB là mức tối đa cho một lần tải lên mà Cloudflare R2 chấp nhận)"}
          className="w-80"
          slotProps={{ htmlInput: { min: 0.1, max: 5, step: 0.1 }, input: { endAdornment: <InputAdornment position="end">GB</InputAdornment> } }}
        />
        <Button variant="contained" onClick={save} disabled={invalid || unchanged || saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined} className="!mt-2">
          Lưu
        </Button>
      </div>
      {settings.updatedAt && (
        <Typography variant="caption" color="text.secondary" component="p" className="!mt-2">
          Thay đổi lần cuối bởi {settings.updatedByName ?? "một thành viên"} · {formatDateTime(settings.updatedAt)}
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
      notify("Đã huỷ liên kết Google Drive.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không huỷ liên kết được Google Drive.", "error");
    } finally {
      setUnlinking(false);
    }
  };

  return (
    <Card className="p-5">
      <Typography variant="subtitle1" className="!font-semibold">
        Dịch vụ đã liên kết
      </Typography>
      <Typography variant="body2" color="text.secondary" className="!mb-4">
        Tài khoản riêng của bạn. Chỉ bạn dùng được những gì bạn liên kết ở đây.
      </Typography>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
        <AddToDriveIcon className="text-slate-500" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Google Drive</span>
            {data?.googleDrive && <Chip size="small" color="success" label="Đã liên kết" />}
          </div>
          <Typography variant="body2" color="text.secondary">
            {data?.googleDrive
              ? `${data.googleDrive.email || "Tài khoản Google"} · liên kết ngày ${formatDate(data.googleDrive.linkedAt)}`
              : "Liên kết một lần để chọn video từ Drive mà không phải đăng nhập mỗi lần. App chỉ mở được những file bạn chọn."}
          </Typography>
        </div>
        {error ? (
          <Typography variant="body2" color="error">
            Không tải được
          </Typography>
        ) : !data ? (
          <Skeleton variant="rounded" width={150} height={36} />
        ) : !data.googleDriveAvailable ? (
          <Chip size="small" label="Chưa cấu hình trên server" />
        ) : data.googleDrive ? (
          <Button variant="outlined" color="error" onClick={unlink} disabled={unlinking} startIcon={unlinking ? <CircularProgress size={16} /> : <LinkOffIcon />}>
            Huỷ liên kết
          </Button>
        ) : (
          <Button variant="contained" href={driveConnectUrl("/settings")} startIcon={<AddToDriveIcon />}>
            Liên kết Google Drive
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
      notify("Đã huỷ liên kết Kho Drive. File, thư mục và sheet vẫn nằm trong Google Drive đó.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không huỷ liên kết được Kho Drive.", "error");
    } finally {
      setUnlinking(false);
    }
  };

  return (
    <Card className="p-5">
      <Typography variant="subtitle1" className="!font-semibold">
        Kho Drive
      </Typography>
      <Typography variant="body2" color="text.secondary" className="!mb-4">
        Một tài khoản Google dùng chung cho cả team. Trang Kho Drive tải video lên tài khoản này và ghi từng video vào một Google Sheet.
      </Typography>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
        <AddToDriveIcon className="text-slate-500" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Google Drive của team</span>
            {data?.account && <Chip size="small" color="success" label="Đã liên kết" />}
          </div>
          <Typography variant="body2" color="text.secondary">
            {data?.account
              ? `${data.account.email || "Tài khoản Google"} · liên kết ngày ${formatDate(data.account.linkedAt)}${data.account.linkedByName ? ` bởi ${data.account.linkedByName}` : ""}`
              : "Liên kết tài khoản sẽ chứa video, ví dụ tài khoản có gói lưu trữ Google One. App chỉ thấy những file do nó tạo ra."}
          </Typography>
          {data?.account && (
            <div className="mt-1 flex flex-wrap gap-3 text-sm">
              {data.folderUrl && (
                <a href={data.folderUrl} target="_blank" rel="noopener" className="text-brand hover:underline">
                  Mở thư mục
                </a>
              )}
              {data.sheetUrl && (
                <a href={data.sheetUrl} target="_blank" rel="noopener" className="text-brand hover:underline">
                  Mở sheet nhật ký
                </a>
              )}
              {!data.folderUrl && <span className="text-amber-700">Thư mục và sheet sẽ được tạo ở lần tải lên đầu tiên.</span>}
            </div>
          )}
        </div>
        {error ? (
          <Typography variant="body2" color="error">
            Không tải được
          </Typography>
        ) : !data ? (
          <Skeleton variant="rounded" width={150} height={36} />
        ) : !data.available ? (
          <Chip size="small" label="Chưa cấu hình trên server" />
        ) : data.account ? (
          <div className="flex gap-2">
            <Button variant="outlined" href={archiveConnectUrl("/settings")}>
              Đổi
            </Button>
            <Button variant="outlined" color="error" onClick={unlink} disabled={unlinking} startIcon={unlinking ? <CircularProgress size={16} /> : <LinkOffIcon />}>
              Huỷ liên kết
            </Button>
          </div>
        ) : (
          <Button variant="contained" href={archiveConnectUrl("/settings")} startIcon={<AddToDriveIcon />}>
            Liên kết tài khoản
          </Button>
        )}
      </div>
    </Card>
  );
}
