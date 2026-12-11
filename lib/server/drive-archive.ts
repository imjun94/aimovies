import "server-only";
import type { DocumentSnapshot } from "firebase-admin/firestore";
import type { SessionUser } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatBytes, formatVideoTitle } from "@/lib/format";
import { archiveEditableSchema, type ArchiveEditable, type ArchiveUploadInput } from "@/lib/schemas";
import type { ArchiveVideo, DriveArchive, SheetSyncResult } from "@/lib/types";
import { recordAction } from "./activity";
import { ApiError } from "./api";
import { APP_TIMEZONE } from "./env";
import { archiveVideosCol, fromSnapshot } from "./firestore";
import { ARCHIVE_DRIVE, completeDriveLink, driveAccessToken, getDriveLink, isDriveLinkAvailable } from "./google-drive-link";

/**
 * Drive archive: one team Google account holds the videos and a Google Sheet that logs them.
 *
 *   GU Team Videos/            (folder the app creates in that account's My Drive)
 *     GU Team Videos log       (the sheet: one row per video, "ID video" = the Firestore id)
 *     <Genre>/<Name>/<Episode>.mp4
 *
 * The app only has the drive.file scope, so it sees just what it created. The browser sends the
 * file straight to Drive through a resumable upload session the server opens, so no size limit of
 * ours or Vercel's applies.
 */

const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const ROOT_FOLDER_NAME = "GU Team Videos";
const SHEET_NAME = "GU Team Videos log";
export const SHEET_HEADERS = ["ID video", "Thể loại", "Tên phim", "Tập", "Mô tả", "Tên file", "Dung lượng", "Link Drive", "Người tải lên", "Thời gian tải lên"];

/** Where the folder and sheet are, for the account in `config/drive-archive-link`. */
const workspaceDoc = () => adminDb().collection("config").doc("drive-archive");

interface Workspace {
  email: string;
  folderId: string;
  sheetId: string;
  linkedByName: string | null;
}

const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;
const sheetUrl = (id: string) => `https://docs.google.com/spreadsheets/d/${id}/edit`;

// --- Google API calls ---------------------------------------------------------------------------

async function google<T>(url: string, accessToken: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<{ data: T; res: Response }> {
  const res = await fetch(url, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${accessToken}`, ...(init.body !== undefined ? { "Content-Type": "application/json; charset=UTF-8" } : {}), ...init.headers },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    const message = data.error?.message ?? `HTTP ${res.status}`;
    console.error(`[drive-archive] ${init.method ?? "GET"} ${url.split("?")[0]} → ${res.status}: ${message}`);
    // Most likely: the Drive or Sheets API isn't enabled in the Google Cloud project.
    throw new ApiError(502, `Google báo lỗi: ${message}`);
  }
  return { data, res };
}

/** Drive query string literal. */
const q = (value: string) => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

async function exists(fileId: string, accessToken: string): Promise<boolean> {
  const res = await fetch(`${DRIVE_FILES}/${encodeURIComponent(fileId)}?fields=trashed`, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (res.status === 404) return false;
  if (!res.ok) throw new ApiError(502, `Google Drive trả về lỗi ${res.status}.`);
  return !((await res.json()) as { trashed?: boolean }).trashed;
}

async function createFile(accessToken: string, metadata: { name: string; mimeType: string; parents?: string[] }): Promise<string> {
  const { data } = await google<{ id: string }>(`${DRIVE_FILES}?fields=id`, accessToken, { body: metadata });
  return data.id;
}

/** A folder by name inside `parentId`, created on first use. */
async function childFolder(name: string, parentId: string, accessToken: string): Promise<string> {
  const query = `mimeType = '${FOLDER_MIME}' and name = ${q(name)} and ${q(parentId)} in parents and trashed = false`;
  const { data } = await google<{ files: { id: string }[] }>(`${DRIVE_FILES}?q=${encodeURIComponent(query)}&fields=files(id)&pageSize=1`, accessToken);
  return data.files[0]?.id ?? createFile(accessToken, { name, mimeType: FOLDER_MIME, parents: [parentId] });
}

/** A new log sheet in the archive folder: bold, frozen header row. */
async function createSheet(folderId: string, accessToken: string): Promise<string> {
  const id = await createFile(accessToken, { name: SHEET_NAME, mimeType: SHEET_MIME, parents: [folderId] });
  const { data } = await google<{ sheets: { properties: { sheetId: number } }[] }>(`${SHEETS}/${id}?fields=sheets.properties.sheetId`, accessToken);
  const sheetId = data.sheets[0].properties.sheetId;
  await google(`${SHEETS}/${id}:batchUpdate`, accessToken, {
    body: {
      requests: [
        { updateSheetProperties: { properties: { sheetId, title: "Video", gridProperties: { frozenRowCount: 1 } }, fields: "title,gridProperties.frozenRowCount" } },
        {
          updateCells: {
            start: { sheetId, rowIndex: 0, columnIndex: 0 },
            rows: [{ values: SHEET_HEADERS.map((h) => ({ userEnteredValue: { stringValue: h }, userEnteredFormat: { textFormat: { bold: true } } })) }],
            fields: "userEnteredValue,userEnteredFormat.textFormat.bold",
          },
        },
      ],
    },
  });
  return id;
}

// --- Workspace (folder + sheet) -----------------------------------------------------------------

async function readWorkspace(): Promise<Workspace | null> {
  const snap = await workspaceDoc().get();
  return snap.exists ? (snap.data() as Workspace) : null;
}

/**
 * The folder and sheet for the linked account, recreated if they were deleted or the archive was
 * linked to a different account. A recreated sheet starts empty (the old one is gone).
 */
async function ensureWorkspace(email: string, accessToken: string, linkedByName?: string): Promise<Workspace> {
  const saved = await readWorkspace();
  const same = saved?.email === email ? saved : null;
  const folderId = same && (await exists(same.folderId, accessToken)) ? same.folderId : await createFile(accessToken, { name: ROOT_FOLDER_NAME, mimeType: FOLDER_MIME });
  const sheetId = same && folderId === same.folderId && (await exists(same.sheetId, accessToken)) ? same.sheetId : await createSheet(folderId, accessToken);
  const workspace: Workspace = { email, folderId, sheetId, linkedByName: linkedByName ?? same?.linkedByName ?? null };
  if (!same || same.folderId !== folderId || same.sheetId !== sheetId || same.linkedByName !== workspace.linkedByName) await workspaceDoc().set(workspace);
  return workspace;
}

async function archiveSession(): Promise<{ accessToken: string; workspace: Workspace }> {
  const link = await getDriveLink(ARCHIVE_DRIVE);
  if (!link) throw new ApiError(409, "Hãy liên kết Kho Drive của team trong Cài đặt trước.");
  const { accessToken } = await driveAccessToken(ARCHIVE_DRIVE);
  return { accessToken, workspace: await ensureWorkspace(link.email, accessToken) };
}

/** OAuth callback for the archive: store the link, then set up the folder and sheet right away. */
export async function linkArchiveDrive(user: SessionUser, code: string, redirectUri: string): Promise<void> {
  const link = await completeDriveLink(ARCHIVE_DRIVE, code, redirectUri);
  await recordAction(user, "settings_changed", `vừa liên kết Kho Drive với tài khoản ${link.email || "Google"}`, "/settings");
  try {
    const { accessToken } = await driveAccessToken(ARCHIVE_DRIVE);
    await ensureWorkspace(link.email, accessToken, user.displayName);
  } catch (err) {
    // The link is stored; the first upload tries the setup again and shows the error.
    console.error("[drive-archive] folder/sheet setup failed", err);
  }
}

export async function getDriveArchive(): Promise<DriveArchive> {
  if (!isDriveLinkAvailable()) return { available: false, account: null, folderUrl: null, sheetUrl: null };
  const [link, workspace] = await Promise.all([getDriveLink(ARCHIVE_DRIVE), readWorkspace()]);
  const current = link && workspace?.email === link.email ? workspace : null;
  return {
    available: true,
    account: link ? { ...link, linkedByName: current?.linkedByName ?? null } : null,
    folderUrl: current ? folderUrl(current.folderId) : null,
    sheetUrl: current ? sheetUrl(current.sheetId) : null,
  };
}

// --- Videos -------------------------------------------------------------------------------------

const toArchiveVideo = (snap: DocumentSnapshot): ArchiveVideo => {
  const video = fromSnapshot<ArchiveVideo>(snap);
  return { ...video, genre: video.genre ?? "", driveFolderId: video.driveFolderId ?? null };
};

export async function listArchiveVideos(): Promise<ArchiveVideo[]> {
  const snap = await archiveVideosCol().orderBy("createdAt", "desc").limit(1000).get();
  return snap.docs.map(toArchiveVideo);
}

/** The <Genre>/<Name> folder inside the archive folder, created on first use. */
async function seriesFolder(details: { genre: string; name: string }, rootId: string, accessToken: string): Promise<string> {
  return childFolder(details.name, await childFolder(details.genre, rootId, accessToken), accessToken);
}

/** "Tập 1" + "clip.MP4" → "Tập 1.mp4". */
function driveFileName(episode: string, uploadedName: string): string {
  const ext = /\.[a-z0-9]{1,5}$/i.exec(uploadedName)?.[0].toLowerCase() ?? ".mp4";
  return `${episode}${ext}`;
}

/**
 * Step 1: create the doc and open a resumable upload session in the series folder. Drive only
 * answers the browser's chunk uploads (CORS) when the session was opened with the page's Origin.
 */
export async function createArchiveUpload(user: SessionUser, input: ArchiveUploadInput, origin: string): Promise<{ video: ArchiveVideo; uploadUrl: string }> {
  const { accessToken, workspace } = await archiveSession();
  const parent = await seriesFolder(input, workspace.folderId, accessToken);
  const ref = archiveVideosCol().doc();

  const res = await fetch(`${DRIVE_UPLOAD}?uploadType=resumable&fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": input.contentType,
      "X-Upload-Content-Length": String(input.sizeBytes),
      Origin: origin,
    },
    body: JSON.stringify({
      name: driveFileName(input.episode, input.fileName),
      mimeType: input.contentType,
      parents: [parent],
      ...(input.description ? { description: input.description } : {}),
      // Lets step 2 find the file without trusting anything the browser reports.
      appProperties: { videoId: ref.id },
    }),
    cache: "no-store",
  });
  const uploadUrl = res.headers.get("location");
  if (!res.ok || !uploadUrl) {
    console.error(`[drive-archive] resumable session → ${res.status}: ${await res.text().catch(() => "")}`);
    throw new ApiError(502, "Google Drive không nhận tệp tải lên. Vui lòng thử lại.");
  }

  const now = new Date();
  await ref.set({
    genre: input.genre,
    name: input.name,
    episode: input.episode,
    title: formatVideoTitle(input.name, input.episode),
    description: input.description,
    fileName: input.fileName,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    status: "uploading",
    driveFileId: null,
    driveUrl: null,
    driveFolderId: parent,
    inSheet: false,
    createdBy: user.uid,
    createdByName: user.displayName,
    createdAt: now,
    updatedAt: now,
  });
  return { video: toArchiveVideo(await ref.get()), uploadUrl };
}

const sheetTime = new Intl.DateTimeFormat("sv-SE", { timeZone: APP_TIMEZONE, dateStyle: "short", timeStyle: "short" });

async function appendSheetRow(video: ArchiveVideo, sheetId: string, accessToken: string): Promise<void> {
  const row = [video.id, video.genre, video.name, video.episode, video.description, video.fileName, formatBytes(video.sizeBytes), video.driveUrl ?? "", video.createdByName, sheetTime.format(new Date(video.createdAt))];
  // "A1" without a tab name = the first tab, so renaming it doesn't break logging. RAW: never parsed as formulas.
  await google(`${SHEETS}/${sheetId}/values/A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, accessToken, { body: { values: [row] } });
}

/**
 * Step 2, after the browser has sent the last chunk: confirm the file is in Drive, then log it in
 * the sheet. Safe to call again: a video that is in Drive but not yet in the sheet gets its row.
 */
export async function completeArchiveUpload(id: string): Promise<ArchiveVideo> {
  const ref = archiveVideosCol().doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new ApiError(404, "Không tìm thấy video.");
  let video = toArchiveVideo(snap);
  if (video.status === "ready" && video.inSheet) return video;

  const { accessToken, workspace } = await archiveSession();

  if (video.status === "uploading") {
    const query = `appProperties has { key='videoId' and value=${q(id)} } and trashed = false`;
    const { data } = await google<{ files: { id: string; size?: string; webViewLink?: string }[] }>(
      `${DRIVE_FILES}?q=${encodeURIComponent(query)}&fields=files(id,size,webViewLink)&pageSize=1`,
      accessToken,
    );
    const file = data.files[0];
    if (!file) throw new ApiError(400, "Việc tải lên Google Drive chưa hoàn tất. Vui lòng thử lại.");
    await ref.update({
      status: "ready",
      driveFileId: file.id,
      driveUrl: file.webViewLink ?? `https://drive.google.com/file/d/${file.id}/view`,
      sizeBytes: Number(file.size ?? video.sizeBytes),
      updatedAt: new Date(),
    });
    video = toArchiveVideo(await ref.get());
    await recordAction({ uid: video.createdBy, displayName: video.createdByName }, "archive_upload", `vừa tải “${video.title}” lên Kho Drive`, "/archive");
  }

  try {
    await appendSheetRow(video, workspace.sheetId, accessToken);
    await ref.update({ inSheet: true, updatedAt: new Date() });
    return { ...video, inSheet: true };
  } catch (err) {
    // The video is safe in Drive; the page offers "Add to sheet" to retry.
    console.error("[drive-archive] sheet row failed", err);
    return video;
  }
}

/** Removes an upload that never finished (nothing reached Drive). Finished videos are managed in Drive. */
export async function deleteArchiveUpload(id: string): Promise<void> {
  const ref = archiveVideosCol().doc(id);
  const snap = await ref.get();
  if (!snap.exists) return;
  if (snap.get("status") !== "uploading") throw new ApiError(409, "Video này đã có trên Google Drive. Hãy xoá trên Drive và trong sheet.");
  await ref.delete();
}

// --- Sync back from the sheet -------------------------------------------------------------------

/** Sheet columns read back, by header (old English headers too); the order in the sheet doesn't matter. */
const SYNC_COLUMNS: Record<"id" | keyof ArchiveEditable, string[]> = {
  id: ["id video", "video id"],
  genre: ["thể loại", "genre"],
  name: ["tên phim", "name"],
  episode: ["tập", "episode"],
  description: ["mô tả", "description"],
};

/**
 * Pulls edits made in the sheet back into the app: rows are matched by "ID video", and genre,
 * name, episode and description are copied from the columns that exist. The Drive file follows:
 * renamed to the episode, its description updated, and moved to <Genre>/<Name>. Rows deleted
 * from the sheet leave the app untouched.
 */
export async function syncFromSheet(user: SessionUser): Promise<SheetSyncResult> {
  const { accessToken, workspace } = await archiveSession();
  // "A:Z" without a tab name = the first tab, as when appending.
  const { data } = await google<{ values?: string[][] }>(`${SHEETS}/${workspace.sheetId}/values/A:Z`, accessToken);
  const [header = [], ...rows] = data.values ?? [];
  const labels = header.map((h) => h.trim().toLowerCase());
  const column = Object.fromEntries(Object.entries(SYNC_COLUMNS).map(([key, names]) => [key, labels.findIndex((l) => names.includes(l))])) as Record<keyof typeof SYNC_COLUMNS, number>;
  if (column.id < 0) throw new ApiError(400, "Sheet không có cột “ID video” ở dòng đầu, nên không biết dòng nào ứng với video nào.");

  const videos = new Map((await listArchiveVideos()).map((v) => [v.id, v]));
  const result: SheetSyncResult = { rows: 0, updated: 0, moved: 0, skipped: [] };

  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2;
    const id = row[column.id]?.trim();
    if (!id) continue;
    result.rows++;
    const video = videos.get(id);
    if (!video) {
      result.skipped.push({ row: rowNumber, reason: "ID video không có trong app" });
      continue;
    }

    const cell = (key: keyof ArchiveEditable) => (column[key] >= 0 ? (row[column[key]] ?? "") : video[key]);
    const parsed = archiveEditableSchema.safeParse({ genre: cell("genre"), name: cell("name"), episode: cell("episode"), description: cell("description") });
    if (!parsed.success) {
      result.skipped.push({ row: rowNumber, reason: parsed.error.issues[0].message });
      continue;
    }
    const next = parsed.data;
    const changed = (Object.keys(next) as (keyof ArchiveEditable)[]).some((k) => next[k] !== video[k]);

    let driveFolderId = video.driveFolderId;
    if (video.status === "ready" && video.driveFileId && (changed || !driveFolderId)) {
      try {
        const moved = await syncDriveFile(video, next, workspace.folderId, accessToken);
        driveFolderId = moved.folderId;
        if (moved.moved) result.moved++;
      } catch (err) {
        console.error(`[drive-archive] sync: Drive file of ${id} not updated`, err);
        result.skipped.push({ row: rowNumber, reason: "đã cập nhật trong app nhưng không đổi được file trên Drive" });
      }
    }

    if (changed || driveFolderId !== video.driveFolderId) {
      await archiveVideosCol()
        .doc(id)
        .update({ ...next, title: formatVideoTitle(next.name, next.episode), driveFolderId, updatedAt: new Date() });
    }
    if (changed) result.updated++;
  }

  if (result.updated > 0) await recordAction(user, "archive_sync", `vừa đồng bộ Kho Drive từ Google Sheet (${result.updated} video thay đổi)`, "/archive");
  return result;
}

/** Renames the Drive file to the episode, updates its description and moves it to <Genre>/<Name>. */
async function syncDriveFile(video: ArchiveVideo, next: ArchiveEditable, rootId: string, accessToken: string): Promise<{ folderId: string; moved: boolean }> {
  const fileId = encodeURIComponent(video.driveFileId!);
  const target = await seriesFolder(next, rootId, accessToken);
  const { data: file } = await google<{ parents?: string[] }>(`${DRIVE_FILES}/${fileId}?fields=parents`, accessToken);
  const from = (file.parents ?? []).filter((p) => p !== target);
  const params = new URLSearchParams({ fields: "id" });
  if (from.length || !file.parents?.includes(target)) {
    params.set("addParents", target);
    if (from.length) params.set("removeParents", from.join(","));
  }
  await google(`${DRIVE_FILES}/${fileId}?${params}`, accessToken, {
    method: "PATCH",
    body: { name: driveFileName(next.episode, video.fileName), description: next.description },
  });
  return { folderId: target, moved: params.has("addParents") };
}
