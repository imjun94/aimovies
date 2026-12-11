"use client";

import { useCallback, useEffect, useState } from "react";
import { formatVideoTitle } from "@/lib/format";
import type { ArchiveUploadInput, VideoDetails } from "@/lib/schemas";
import type { ArchiveVideo } from "@/lib/types";
import { apiFetch } from "./api";
import { UploadError, uploadResumable } from "./drive-resumable";

export interface ArchiveUploadJob {
  key: string;
  title: string;
  phase: "uploading" | "finishing" | "done" | "failed";
  progress: number;
  error: string | null;
  video: ArchiveVideo | null;
}

export type ArchiveDetails = VideoDetails & { description: string };

/** Uploads started on the Drive archive page; warns before leaving while one is running. */
export function useArchiveUploads({ onDone }: { onDone?: (video: ArchiveVideo) => void }) {
  const [jobs, setJobs] = useState<ArchiveUploadJob[]>([]);
  const update = useCallback((key: string, patch: Partial<ArchiveUploadJob>) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...patch } : j))), []);

  const running = jobs.some((j) => j.phase === "uploading" || j.phase === "finishing");
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const upload = useCallback(
    async (file: File, cover: File | null, details: ArchiveDetails) => {
      const key = crypto.randomUUID();
      setJobs((js) => [{ key, title: formatVideoTitle(details.name, details.episode), phase: "uploading", progress: 0, error: null, video: null }, ...js]);
      let created: ArchiveVideo | null = null;
      try {
        const body: ArchiveUploadInput = {
          ...details,
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
          cover: cover && { fileName: cover.name, contentType: cover.type, sizeBytes: cover.size },
        };
        const { video, uploadUrl, coverUploadUrl } = await apiFetch<{ video: ArchiveVideo; uploadUrl: string; coverUploadUrl: string | null }>("/api/archive/videos", { body });
        created = video;
        // One progress bar for both files, weighted by size. The small cover goes first.
        const coverBytes = cover && coverUploadUrl ? cover.size : 0;
        const total = file.size + coverBytes;
        if (cover && coverUploadUrl) await uploadResumable(coverUploadUrl, cover, (p) => update(key, { progress: Math.floor((p * coverBytes) / total) }));
        await uploadResumable(uploadUrl, file, (p) => update(key, { progress: Math.min(99, Math.floor((coverBytes * 100 + p * file.size) / total)) }));
        update(key, { phase: "finishing", progress: 100 });
        const done = await apiFetch<ArchiveVideo>(`/api/archive/videos/${video.id}/complete`, { method: "POST" });
        update(key, { phase: "done", video: done });
        onDone?.(done);
      } catch (err) {
        update(key, { phase: "failed", error: err instanceof Error ? err.message : "Tải lên thất bại." });
        // Nothing reached Drive: drop the half-made entry so the list stays clean.
        if (created && err instanceof UploadError) await apiFetch(`/api/archive/videos/${created.id}`, { method: "DELETE" }).catch(() => undefined);
      }
    },
    [onDone, update],
  );

  const dismiss = useCallback((key: string) => setJobs((js) => js.filter((j) => j.key !== key)), []);

  return { jobs, upload, dismiss, running };
}
