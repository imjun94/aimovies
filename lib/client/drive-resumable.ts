"use client";

/**
 * Browser → Google Drive resumable upload. The server opens the session (it holds the token);
 * the browser sends the file in chunks to the session URL, so a dropped connection only costs
 * the current chunk. Chunk sizes must be multiples of 256 KiB.
 */
const CHUNK_BYTES = 32 * 1024 * 1024;
const MAX_RETRIES = 6;

/** The upload itself failed: nothing usable reached Drive. */
export class UploadError extends Error {}

interface ChunkResult {
  status: number;
  /** "bytes=0-1234": what Drive has stored so far (on 308). */
  range: string | null;
}

function put(url: string, body: Blob | null, contentRange: string, onProgress?: (loaded: number) => void): Promise<ChunkResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Range", contentRange);
    if (onProgress) xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => resolve({ status: xhr.status, range: xhr.getResponseHeader("Range") });
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
}

/** Next byte to send after a 308. */
const nextOffset = (range: string | null) => (range ? Number(range.split("-")[1]) + 1 : 0);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function uploadResumable(url: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  const total = file.size;
  let offset = 0;
  let failures = 0;

  while (true) {
    if (offset >= total) {
      // Drive has every byte but hasn't finished the file yet: ask once more.
      const status = await put(url, null, `bytes */${total}`);
      if (status.status === 200 || status.status === 201) return;
      throw new UploadError("Google Drive chưa hoàn tất việc tải lên. Vui lòng thử lại.");
    }
    const end = Math.min(offset + CHUNK_BYTES, total);
    let result: ChunkResult | null = null;
    try {
      result = await put(url, file.slice(offset, end), `bytes ${offset}-${end - 1}/${total}`, (loaded) => onProgress(Math.min(99, Math.floor(((offset + loaded) / total) * 100))));
    } catch {
      // network error: ask Drive what it has below
    }

    if (result && (result.status === 200 || result.status === 201)) return;
    if (result?.status === 308) {
      offset = result.range ? nextOffset(result.range) : end;
      failures = 0;
      continue;
    }
    if (result && (result.status === 404 || result.status === 410)) throw new UploadError("Phiên tải lên đã hết hạn. Hãy tải video lên lại.");
    if (result && result.status < 500 && result.status !== 429 && result.status !== 408) throw new UploadError(`Google Drive từ chối tệp tải lên (HTTP ${result.status}).`);

    // Network error or a temporary Drive error: wait, then resume from what Drive stored.
    if (++failures > MAX_RETRIES) throw new UploadError("Tải lên Google Drive thất bại. Kiểm tra kết nối mạng rồi thử lại.");
    await sleep(Math.min(30_000, 1000 * 2 ** failures));
    try {
      const status = await put(url, null, `bytes */${total}`);
      if (status.status === 200 || status.status === 201) return;
      if (status.status === 308) offset = nextOffset(status.range);
    } catch {
      // still offline: the next round tries again
    }
  }
}
