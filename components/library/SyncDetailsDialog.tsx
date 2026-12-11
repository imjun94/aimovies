"use client";

import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { useNotify } from "@/components/providers/ToastProvider";
import { apiFetch, useArchiveVideos } from "@/lib/client/api";
import { foldText } from "@/lib/format";
import type { VideoDetails } from "@/lib/schemas";
import type { Video } from "@/lib/types";

const FIELDS: [keyof VideoDetails, string][] = [
  ["genre", "Thể loại"],
  ["name", "Tên phim"],
  ["episode", "Tập"],
];

const key = (d: VideoDetails) => `${d.genre}\u0000${d.name}\u0000${d.episode}`;
const filter = createFilterOptions<VideoDetails>({ stringify: (d) => foldText(`${d.genre} ${d.name} ${d.episode}`) });

/**
 * Takes genre, name and episode from a Drive archive entry (Firestore archiveVideos, which the
 * archive page's "Đồng bộ từ sheet" keeps in line with the sheet). Saving goes through the normal
 * video update, so the R2 file moves to the new folder.
 */
export function SyncDetailsDialog({ video, open, onClose, onSaved }: { video: Video; open: boolean; onClose: () => void; onSaved: (v: Video) => void }) {
  const notify = useNotify();
  const { data: archived, isLoading } = useArchiveVideos();
  const [picked, setPicked] = useState<VideoDetails | null>(null);
  const [saving, setSaving] = useState(false);

  // One option per distinct genre/name/episode; this video's series first, then alphabetical.
  const seriesName = video.name;
  const options = useMemo(() => {
    const unique = new Map<string, VideoDetails>();
    for (const a of archived ?? []) if (a.status === "ready") unique.set(key(a), { genre: a.genre, name: a.name, episode: a.episode });
    const sameSeries = (d: VideoDetails) => (foldText(d.name) === foldText(seriesName) ? 0 : 1);
    return [...unique.values()].sort((a, b) => sameSeries(a) - sameSeries(b) || a.name.localeCompare(b.name) || a.episode.localeCompare(b.episode, undefined, { numeric: true }));
  }, [archived, seriesName]);

  const changed = picked ? FIELDS.filter(([f]) => picked[f] !== video[f]) : [];

  const close = () => {
    if (saving) return;
    setPicked(null);
    onClose();
  };

  const save = async () => {
    if (!picked) return;
    setSaving(true);
    try {
      onSaved(await apiFetch<Video>(`/api/videos/${video.id}`, { method: "PATCH", body: { ...picked, tags: video.tags } }));
      notify("Đã đồng bộ thông tin video");
      setPicked(null);
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không lưu được", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>Đồng bộ thông tin từ Kho Drive</DialogTitle>
      <DialogContent className="space-y-4 !pt-2">
        <Typography variant="body2" color="text.secondary">
          Tìm video tương ứng trong Kho Drive (dữ liệu theo Google Sheet) để lấy thể loại, tên phim và tập. Nếu vừa sửa trên sheet, hãy bấm “Đồng bộ từ sheet” ở trang Kho
          Drive trước.
        </Typography>
        <Autocomplete
          options={options}
          value={picked}
          onChange={(_, v) => setPicked(v)}
          loading={isLoading}
          filterOptions={(opts, state) => filter(opts, { ...state, inputValue: foldText(state.inputValue) })}
          getOptionLabel={(d) => `${d.name} | ${d.episode}`}
          isOptionEqualToValue={(a, b) => key(a) === key(b)}
          noOptionsText={isLoading ? "Đang tải…" : "Không có video nào khớp trong Kho Drive"}
          renderOption={({ key: liKey, ...props }, d) => (
            <li key={liKey} {...props}>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {d.name} · {d.episode}
                </div>
                <div className="text-xs text-slate-500">{d.genre}</div>
              </div>
            </li>
          )}
          renderInput={(params) => <TextField {...params} autoFocus label="Tìm theo thể loại, tên phim hoặc tập" />}
        />
        {picked && (
          <div className="rounded-xl border border-slate-200 p-3 text-sm">
            {changed.length === 0 ? (
              <span className="text-slate-500">Thông tin đã giống với Kho Drive, không có gì để cập nhật.</span>
            ) : (
              <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1.5">
                {changed.map(([f, label]) => (
                  <div key={f} className="contents">
                    <dt className="text-slate-500">{label}</dt>
                    <dd>
                      <span className="text-slate-400 line-through">{video[f] || "(trống)"}</span> → <span className="font-medium">{picked[f]}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
        {changed.length > 0 && !video.fileDeleted && (
          <Typography variant="caption" color="text.secondary" component="p">
            Khi cập nhật, file sẽ được chuyển sang thư mục và tên mới trong kho lưu trữ. Các bài đã đăng không bị ảnh hưởng.
          </Typography>
        )}
      </DialogContent>
      <DialogActions className="!px-6 !pb-5">
        <Button onClick={close} disabled={saving} className="!mr-auto">
          Huỷ
        </Button>
        <Button variant="contained" onClick={save} disabled={changed.length === 0 || saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}>
          Cập nhật
        </Button>
      </DialogActions>
    </Dialog>
  );
}
