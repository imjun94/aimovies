/** Display timezone. Matches APP_TIMEZONE on the server. */
export const TIMEZONE = "Asia/Ho_Chi_Minh";

const dateTimeFmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dateFmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export const formatDateTime = (iso: string | null) => (iso ? dateTimeFmt.format(new Date(iso)) : "—");
export const formatDate = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : "—");

export function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1000)), units.length - 1);
  return `${(bytes / 1000 ** i).toFixed(i >= 2 ? 1 : 0)} ${units[i]}`;
}

export function formatDuration(sec: number | null): string {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Deterministic gradient per id, used as a stand-in thumbnail. */
export function thumbGradient(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 70% 55%), hsl(${(h + 50) % 360} 75% 40%))`;
}

/** Default post title and the video's display title: "Name | Episode". */
export const formatVideoTitle = (name: string, episode: string) => (episode ? `${name} | ${episode}` : name);

/** Accent-insensitive search key: "lang thang" matches "Lang Thang" and "Lãng Thăng". */
export const foldText = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();

/**
 * Folder/file-safe slug for storage paths: Vietnamese diacritics removed ("Tập 1" → "tap-1"),
 * so keys stay readable in the R2 dashboard and URL-safe for Upload-Post to fetch.
 */
export function storageSlug(text: string): string {
  const slug = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return slug || "untitled";
}
