"use client";

import { useCallback, useState } from "react";
import { formatBytes, formatVideoTitle } from "@/lib/format";
import { ALLOWED_VIDEO_TYPES, DEFAULT_MAX_UPLOAD_BYTES, type ImportDriveInput, type UploadUrlInput, type VideoDetails } from "@/lib/schemas";
import type { Video } from "@/lib/types";
import { apiFetch, useConfig } from "./api";
import { pickDriveVideo, type PickedDriveFile } from "./drive-picker";

/** Reads duration in the browser from the <video> element's metadata (architecture §5.3). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    el.src = url;
  });
}

/** PUT to the presigned R2 URL with upload progress (fetch can't report upload progress). */
function putWithProgress(url: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload to storage failed (HTTP ${xhr.status}).`)));
    xhr.onerror = () => reject(new Error("Upload to storage failed. Check your connection, or the R2 bucket's CORS rule."));
    xhr.send(file);
  });
}

/** Quick check before uploading; the server checks again against the limit in Settings. */
export function validateVideoFile(file: File, maxBytes: number): string | null {
  if (!(ALLOWED_VIDEO_TYPES as readonly string[]).includes(file.type)) return "Only MP4 (H.264 + AAC) videos are supported.";
  if (file.size > maxBytes) return `“${file.name}” is ${formatBytes(file.size)}, over the ${formatBytes(maxBytes)} limit set in Settings.`;
  return null;
}

/** Browser → R2 upload (architecture §6.2): create doc + presigned URL, PUT the file, confirm. */
export async function uploadVideoFile(file: File, opts: { details: VideoDetails; saveToLibrary: boolean; maxBytes: number }, onProgress: (percent: number) => void): Promise<Video> {
  const { saveToLibrary } = opts;
  const invalid = validateVideoFile(file, opts.maxBytes);
  if (invalid) throw new Error(invalid);
  const body: UploadUrlInput = {
    ...opts.details,
    fileName: file.name,
    contentType: "video/mp4",
    sizeBytes: file.size,
    durationSec: await readDuration(file),
    saveToLibrary,
  };
  const { video, uploadUrl } = await apiFetch<{ video: Video; uploadUrl: string }>("/api/videos/upload-url", { body });
  await putWithProgress(uploadUrl, file, onProgress);
  return apiFetch<Video>(`/api/videos/${video.id}/complete`, { method: "POST" });
}

export function importPickedDriveFile(picked: PickedDriveFile, details: VideoDetails, saveToLibrary: boolean): Promise<Video> {
  const body: ImportDriveInput = { ...details, fileId: picked.id, saveToLibrary };
  return apiFetch<Video>("/api/videos/import-drive", { body });
}

export interface IngestJob {
  key: string;
  name: string;
  source: "upload" | "drive";
  phase: "transferring" | "ready" | "failed";
  /** 0–100 for browser uploads; null when the server copies from Drive (no progress available). */
  progress: number | null;
  error: string | null;
  video: Video | null;
}

/**
 * Tracks uploads/imports started on a page. `saveToLibrary` is true on the Library page;
 * the composer passes false and decides retention when the post is created.
 */
export function useIngestJobs({ saveToLibrary, onReady, onError }: { saveToLibrary: boolean; onReady?: (video: Video) => void; onError?: (message: string) => void }) {
  const [jobs, setJobs] = useState<IngestJob[]>([]);
  const maxBytes = useConfig().data?.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES;

  const update = useCallback((key: string, patch: Partial<IngestJob>) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...patch } : j))), []);

  const run = useCallback(
    async (job: IngestJob, transfer: (onProgress: (p: number) => void) => Promise<Video>) => {
      setJobs((js) => [job, ...js]);
      try {
        const video = await transfer((progress) => update(job.key, { progress }));
        update(job.key, { phase: "ready", progress: 100, video });
        onReady?.(video);
      } catch (err) {
        update(job.key, { phase: "failed", error: err instanceof Error ? err.message : "Upload failed." });
      }
    },
    [onReady, update],
  );

  /** One file per call: name and episode decide where it's stored, so they're set before the upload starts. */
  const uploadFile = useCallback(
    (file: File, details: VideoDetails) => {
      const job: IngestJob = { key: crypto.randomUUID(), name: formatVideoTitle(details.name, details.episode), source: "upload", phase: "transferring", progress: 0, error: null, video: null };
      void run(job, (onProgress) => uploadVideoFile(file, { details, saveToLibrary, maxBytes }, onProgress));
    },
    [maxBytes, run, saveToLibrary],
  );

  const importFromDrive = useCallback(
    async (details: VideoDetails) => {
      let picked: PickedDriveFile | null;
      try {
        picked = await pickDriveVideo();
      } catch (err) {
        onError?.(err instanceof Error ? err.message : "Couldn't open Google Drive.");
        return;
      }
      if (!picked) return;
      const file = picked;
      const job: IngestJob = { key: crypto.randomUUID(), name: formatVideoTitle(details.name, details.episode), source: "drive", phase: "transferring", progress: null, error: null, video: null };
      await run(job, () => importPickedDriveFile(file, details, saveToLibrary));
    },
    [onError, run, saveToLibrary],
  );

  const dismiss = useCallback((key: string) => setJobs((js) => js.filter((j) => j.key !== key)), []);

  return { jobs, uploadFile, importFromDrive, dismiss };
}
