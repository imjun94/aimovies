import "server-only";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { ApiError } from "./api";

const FILES_URL = "https://www.googleapis.com/drive/v3/files";

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number | null;
}

async function driveFetch(url: string, accessToken: string): Promise<Response> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (res.ok) return res;
  if (res.status === 401) throw new ApiError(401, "Quyền truy cập Google Drive đã hết hạn. Hãy chọn lại file.");
  if (res.status === 403 || res.status === 404) throw new ApiError(403, "Ứng dụng không mở được file Drive này. Hãy chọn lại trong cửa sổ chọn file của Drive.");
  throw new ApiError(502, `Google Drive trả về lỗi ${res.status}.`);
}

/** Works only for files the user picked in the Picker (drive.file scope). */
export async function getDriveFileMeta(fileId: string, accessToken: string): Promise<DriveFileMeta> {
  const fields = "id,name,mimeType,size,videoMediaMetadata(durationMillis)";
  const res = await driveFetch(`${FILES_URL}/${encodeURIComponent(fileId)}?fields=${fields}&supportsAllDrives=true`, accessToken);
  const data = (await res.json()) as { id: string; name: string; mimeType: string; size?: string; videoMediaMetadata?: { durationMillis?: string } };
  const ms = Number(data.videoMediaMetadata?.durationMillis);
  return {
    id: data.id,
    name: data.name,
    mimeType: data.mimeType,
    sizeBytes: Number(data.size ?? 0),
    durationSec: Number.isFinite(ms) && ms > 0 ? ms / 1000 : null,
  };
}

export async function openDriveFileStream(fileId: string, accessToken: string): Promise<Readable> {
  const res = await driveFetch(`${FILES_URL}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, accessToken);
  if (!res.body) throw new ApiError(502, "Google Drive trả về file rỗng.");
  return Readable.fromWeb(res.body as WebReadableStream);
}
