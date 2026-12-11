"use client";

import TextField from "@mui/material/TextField";
import { useMemo } from "react";
import { CreatableSelect } from "@/components/CreatableSelect";
import { useArchiveVideos, useLibraryVideos } from "@/lib/client/api";
import { videoDetailsSchema, type VideoDetails } from "@/lib/schemas";

export const EMPTY_DETAILS: VideoDetails = { name: "", episode: "" };

export const detailsComplete = (d: VideoDetails) => videoDetailsSchema.safeParse(d).success;

/**
 * Name (series) + Episode. Name suggests the series already in the Library and the Drive archive,
 * so new episodes land in the same folder and the names match across both.
 */
export function VideoDetailsFields({ value, onChange, disabled, autoFocus }: { value: VideoDetails; onChange: (v: VideoDetails) => void; disabled?: boolean; autoFocus?: boolean }) {
  const { data: videos } = useLibraryVideos();
  const { data: archived } = useArchiveVideos();
  const names = useMemo(
    () => [...new Set([...(videos ?? []), ...(archived ?? [])].map((v) => v.name).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [videos, archived],
  );

  return (
    <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
      <CreatableSelect label="Tên phim" required placeholder="VD: Lang Thang" options={names} value={value.name} onChange={(name) => onChange({ ...value, name })} disabled={disabled} autoFocus={autoFocus} maxLength={100} />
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
