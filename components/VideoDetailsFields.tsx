"use client";

import TextField from "@mui/material/TextField";
import { useMemo } from "react";
import { CreatableSelect } from "@/components/CreatableSelect";
import { useArchiveVideos, useLibraryVideos } from "@/lib/client/api";
import { videoDetailsSchema, type VideoDetails } from "@/lib/schemas";

export const EMPTY_DETAILS: VideoDetails = { genre: "", name: "", episode: "" };

export const detailsComplete = (d: VideoDetails) => videoDetailsSchema.safeParse(d).success;

export const trimDetails = (d: VideoDetails): VideoDetails => ({ genre: d.genre.trim(), name: d.name.trim(), episode: d.episode.trim() });

const sorted = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

/**
 * Genre + Name (series) + Episode. Genre and Name are dropdowns of the values already used in the
 * Library and the Drive archive, with "Thêm mới" for a new one, so videos of one series land in
 * the same folder and the names match everywhere. Choosing a known series fills in its genre.
 */
export function VideoDetailsFields({
  value,
  onChange,
  disabled,
  autoFocus,
  stacked,
}: {
  value: VideoDetails;
  onChange: (v: VideoDetails) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  /** One field per row, for narrow columns. */
  stacked?: boolean;
}) {
  const { data: videos } = useLibraryVideos();
  const { data: archived } = useArchiveVideos();
  const all = useMemo(() => [...(videos ?? []), ...(archived ?? [])], [videos, archived]);
  const genres = useMemo(() => sorted(all.map((v) => v.genre)), [all]);
  // Series of the chosen genre first; every series if no genre is chosen yet.
  const names = useMemo(() => sorted(all.filter((v) => !value.genre || v.genre === value.genre).map((v) => v.name)), [all, value.genre]);

  const changeName = (name: string) => onChange({ ...value, name, genre: value.genre || all.find((v) => v.name === name && v.genre)?.genre || "" });

  return (
    <div className={stacked ? "grid gap-3" : "grid gap-3 sm:grid-cols-[1fr_1.6fr_0.9fr]"}>
      <CreatableSelect label="Thể loại" required placeholder="VD: Du lịch" options={genres} value={value.genre} onChange={(genre) => onChange({ ...value, genre })} disabled={disabled} autoFocus={autoFocus} maxLength={50} />
      <CreatableSelect label="Tên phim" required placeholder="VD: Lang Thang" options={names} value={value.name} onChange={changeName} disabled={disabled} maxLength={100} />
      <TextField
        label="Tập"
        required
        placeholder="VD: Tập 1"
        value={value.episode}
        onChange={(e) => onChange({ ...value, episode: e.target.value })}
        disabled={disabled}
        slotProps={{ htmlInput: { maxLength: 50 } }}
      />
    </div>
  );
}
