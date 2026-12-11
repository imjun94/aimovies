/** The build this code belongs to (ISO build time, set in next.config.ts). */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";

/** RTDB node holding the newest production version; written by the server when a new build starts. */
export const APP_VERSION_PATH = "app-version";

/** ISO timestamps compare correctly as strings. */
export const isNewerVersion = (candidate: string | null | undefined, current = APP_VERSION) => !!candidate && !!current && candidate > current;

/** "11/12/2026 16:51", always in Vietnam time so every viewer sees the same value. */
export function formatVersion(version: string): string {
  const date = new Date(version);
  if (Number.isNaN(date.getTime())) return version;
  return date.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
