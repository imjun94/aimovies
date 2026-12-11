"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import SyncIcon from "@mui/icons-material/Sync";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import { useMemo, useState } from "react";
import { ArchiveUploadDialog } from "@/components/archive/ArchiveUploadDialog";
import { useDriveLinkOutcome } from "@/components/DriveButton";
import { useNotify } from "@/components/providers/ToastProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { apiFetch, archiveConnectUrl, useArchiveVideos, useDriveArchive } from "@/lib/client/api";
import { useArchiveUploads, type ArchiveUploadJob } from "@/lib/client/archive-upload";
import { formatBytes, formatDateTime } from "@/lib/format";
import type { ArchiveVideo, SheetSyncResult } from "@/lib/types";

/** An upload still unfinished after this long was abandoned (tab closed mid-upload). */
const INTERRUPTED_AFTER_MS = 6 * 60 * 60 * 1000;

export default function ArchivePage() {
  useDriveLinkOutcome();
  const notify = useNotify();
  const { data: archive, error: archiveError } = useDriveArchive();
  const { data: videos, error, isLoading, mutate } = useArchiveVideos();
  const [syncing, setSyncing] = useState(false);

  /** Pulls edits made in the sheet (genre, name, episode, description) back into the app and Drive. */
  const syncFromSheet = async () => {
    setSyncing(true);
    try {
      const r = await apiFetch<SheetSyncResult>("/api/archive/sync", { method: "POST" });
      await mutate();
      const done = r.updated || r.moved ? `Đã cập nhật ${r.updated} video${r.moved ? `, chuyển ${r.moved} file trên Drive` : ""}.` : `Không có thay đổi (${r.rows} dòng).`;
      const skipped = r.skipped.length ? ` Bỏ qua ${r.skipped.length} dòng: ${r.skipped.slice(0, 3).map((s) => `dòng ${s.row} (${s.reason})`).join(", ")}${r.skipped.length > 3 ? "…" : ""}.` : "";
      notify(done + skipped, r.skipped.length ? "warning" : "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không đồng bộ được từ sheet.", "error");
    } finally {
      setSyncing(false);
    }
  };
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");

  const { jobs, upload, dismiss } = useArchiveUploads({
    onDone: (video) => {
      notify(video.inSheet ? `“${video.title}” đã có trên Google Drive và trong sheet` : `“${video.title}” đã có trên Google Drive, nhưng chưa ghi được vào sheet`, video.inSheet ? "success" : "warning");
      void mutate();
    },
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (videos ?? []).filter((v) => !q || [v.genre, v.name, v.episode, v.description].some((t) => t.toLowerCase().includes(q)));
  }, [videos, query]);

  const linked = !!archive?.account;

  return (
    <>
      <PageHeader
        title="Kho Drive"
        subtitle="Video được lưu trong Google Drive của team. Mỗi lần tải lên đều được ghi vào Google Sheet, kèm ID video."
        actionsPlacement="below"
        actions={
          <>
            {archive?.sheetUrl && (
              <>
                <Button variant="outlined" href={archive.sheetUrl} target="_blank" rel="noopener" startIcon={<TableChartOutlinedIcon />}>
                  Mở sheet
                </Button>
                <Tooltip title="Lấy thay đổi về thể loại, tên phim, tập, mô tả từ Google Sheet vào app; file trên Drive được đổi tên và chuyển thư mục theo">
                  <span>
                    <Button variant="outlined" onClick={syncFromSheet} disabled={syncing} startIcon={syncing ? <CircularProgress size={16} /> : <SyncIcon />}>
                      Đồng bộ từ sheet
                    </Button>
                  </span>
                </Tooltip>
              </>
            )}
            {archive?.folderUrl && (
              <Button variant="outlined" href={archive.folderUrl} target="_blank" rel="noopener" startIcon={<FolderOutlinedIcon />}>
                Mở thư mục
              </Button>
            )}
            <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} onClick={() => setAdding(true)} disabled={!linked}>
              Tải video lên
            </Button>
          </>
        }
      />

      <ArchiveUploadDialog open={adding} onClose={() => setAdding(false)} onUpload={(file, cover, details) => void upload(file, cover, details)} />

      {archiveError ? (
        <Alert severity="error" className="!mb-6">
          Không tải được thông tin Kho Drive: {archiveError.message}
        </Alert>
      ) : archive && !archive.available ? (
        <Alert severity="info" className="!mb-6">
          Google Drive chưa được cấu hình trên server (GOOGLE_OAUTH_CLIENT_ID / _SECRET, TOKEN_ENCRYPTION_KEY).
        </Alert>
      ) : archive && !linked ? (
        <Alert
          severity="info"
          className="!mb-6"
          action={
            <Button color="inherit" size="small" href={archiveConnectUrl("/archive")} startIcon={<AddToDriveIcon />}>
              Liên kết
            </Button>
          }
        >
          Liên kết tài khoản Google chứa video của team. Chỉ cần liên kết một lần cho mọi người; app sẽ tạo thư mục “GU Team Videos” và sheet nhật ký trong đó.
        </Alert>
      ) : null}

      {jobs.length > 0 && (
        <div className="mb-6 grid gap-2 md:grid-cols-2">
          {jobs.map((job) => (
            <UploadRow key={job.key} job={job} onDismiss={() => dismiss(job.key)} />
          ))}
        </div>
      )}

      {(videos?.length ?? 0) > 0 && (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3">
          <TextField
            placeholder="Tìm theo thể loại, tên phim, tập hoặc mô tả"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full md:w-96"
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
          />
        </div>
      )}

      {error ? (
        <Alert severity="error">{error.message}</Alert>
      ) : isLoading ? (
        <Skeleton variant="rounded" height={240} />
      ) : videos?.length === 0 ? (
        <EmptyState
          icon={<AddToDriveIcon sx={{ fontSize: 48 }} />}
          title="Kho Drive chưa có video nào"
          description="Tải video lên kèm tên phim, tập và mô tả. Video sẽ vào Google Drive và được ghi một dòng trong sheet."
          action={
            linked && (
              <Button variant="contained" startIcon={<CloudUploadOutlinedIcon />} onClick={() => setAdding(true)}>
                Tải video lên
              </Button>
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<SearchIcon sx={{ fontSize: 48 }} />} title="Không có video phù hợp" action={<Button onClick={() => setQuery("")}>Xoá tìm kiếm</Button>} />
      ) : (
        <ArchiveTable videos={filtered} onChanged={() => void mutate()} />
      )}
    </>
  );
}

function UploadRow({ job, onDismiss }: { job: ArchiveUploadJob; onDismiss: () => void }) {
  const active = job.phase === "uploading" || job.phase === "finishing";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <AddToDriveIcon className="text-emerald-600" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{job.title}</span>
          {job.phase === "done" && <CheckCircleIcon sx={{ fontSize: 16 }} className="text-emerald-600" />}
          {job.phase === "failed" && <ErrorOutlineIcon sx={{ fontSize: 16 }} className="text-red-600" />}
        </div>
        {active && (
          <div className="mt-1.5 flex items-center gap-2">
            <LinearProgress className="flex-1" variant={job.phase === "finishing" ? "indeterminate" : "determinate"} value={job.progress} />
            <span className="w-32 text-right text-xs text-slate-500">{job.phase === "finishing" ? "Đang ghi vào sheet…" : `Đã tải lên ${job.progress}%`}</span>
          </div>
        )}
        {job.phase === "done" && <div className="text-xs text-slate-500">{job.video?.inSheet ? "Đã có trên Google Drive · đã ghi vào sheet" : "Đã có trên Google Drive · chưa ghi vào sheet"}</div>}
        {job.phase === "failed" && <div className="text-xs text-red-600">{job.error}</div>}
      </div>
      {!active && (
        <IconButton size="small" onClick={onDismiss} aria-label="Đóng">
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </div>
  );
}

function ArchiveTable({ videos, onChanged }: { videos: ArchiveVideo[]; onChanged: () => void }) {
  const notify = useNotify();
  const [busy, setBusy] = useState<string | null>(null);
  // Page-load time is precise enough for a 6-hour cut-off.
  const [loadedAt] = useState(() => Date.now());

  const act = async (id: string, run: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await run();
      notify(done);
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Đã có lỗi xảy ra.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Thể loại</TableCell>
            <TableCell>Tên phim</TableCell>
            <TableCell>Tập</TableCell>
            <TableCell>Mô tả</TableCell>
            <TableCell align="right">Dung lượng</TableCell>
            <TableCell>Tải lên lúc</TableCell>
            <TableCell>Trạng thái</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {videos.map((v) => {
            const interrupted = v.status === "uploading" && loadedAt - new Date(v.createdAt).getTime() > INTERRUPTED_AFTER_MS;
            return (
              <TableRow key={v.id} hover>
                <TableCell>{v.genre || "—"}</TableCell>
                <TableCell className="!font-medium">{v.name}</TableCell>
                <TableCell>{v.episode}</TableCell>
                <TableCell className="max-w-xs">
                  <Tooltip title={v.description} placement="bottom-start">
                    <span className="line-clamp-2 text-slate-600">{v.description || "—"}</span>
                  </Tooltip>
                </TableCell>
                <TableCell align="right" className="whitespace-nowrap">
                  {formatBytes(v.sizeBytes)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div>{formatDateTime(v.createdAt)}</div>
                  <div className="text-xs text-slate-500">{v.createdByName}</div>
                </TableCell>
                <TableCell>
                  {v.status === "ready" ? (
                    v.inSheet ? (
                      <Chip size="small" color="success" variant="outlined" label="Đã có trên Drive và sheet" />
                    ) : (
                      <Button size="small" color="warning" disabled={busy === v.id} onClick={() => act(v.id, () => apiFetch(`/api/archive/videos/${v.id}/complete`, { method: "POST" }), "Đã thêm vào sheet.")}>
                        Thêm vào sheet
                      </Button>
                    )
                  ) : interrupted ? (
                    <Chip size="small" color="error" variant="outlined" label="Bị gián đoạn" />
                  ) : (
                    <Chip size="small" color="info" variant="outlined" label="Đang tải lên" />
                  )}
                </TableCell>
                <TableCell align="right" className="whitespace-nowrap">
                  {v.coverUrl && (
                    <Tooltip title="Xem ảnh bìa">
                      <IconButton size="small" href={v.coverUrl} target="_blank" rel="noopener">
                        <ImageOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {v.driveUrl && (
                    <Tooltip title="Mở trong Google Drive">
                      <IconButton size="small" href={v.driveUrl} target="_blank" rel="noopener">
                        <OpenInNewIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {interrupted && (
                    <Tooltip title="Xoá (chưa có gì lên Drive)">
                      <IconButton size="small" disabled={busy === v.id} onClick={() => act(v.id, () => apiFetch(`/api/archive/videos/${v.id}`, { method: "DELETE" }), "Đã xoá.")}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
