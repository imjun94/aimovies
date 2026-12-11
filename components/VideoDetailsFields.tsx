"use client";

import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import { useMemo } from "react";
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
      <Autocomplete
        freeSolo
        options={names}
        inputValue={value.name}
        onInputChange={(_, name) => onChange({ ...value, name })}
        disabled={disabled}
        renderInput={(params) => <TextField {...params} label="Name" required placeholder="e.g. Lang Thang" autoFocus={autoFocus} />}
      />
      <TextField
        label="Episode"
        required
        placeholder="e.g. Tập 1"
        value={value.episode}
        onChange={(e) => onChange({ ...value, episode: e.target.value })}
        disabled={disabled}
        slotProps={{ htmlInput: { maxLength: 50 } }}
      />
    </div>
  );
}
