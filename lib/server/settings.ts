import "server-only";
import type { SessionUser } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatBytes } from "@/lib/format";
import { DEFAULT_MAX_UPLOAD_BYTES, type UpdateSettingsInput } from "@/lib/schemas";
import type { AppSettings } from "@/lib/types";
import { recordAction } from "./activity";
import { ApiError } from "./api";
import { fromSnapshot } from "./firestore";

/** Team-wide settings live in one doc next to the allowlist (`config/access`). */
const settingsDoc = () => adminDb().collection("config").doc("app");

interface SettingsDoc {
  maxUploadBytes?: number;
  updatedAt?: string;
  updatedByName?: string;
}

export async function getSettings(): Promise<AppSettings> {
  const snap = await settingsDoc().get();
  const data: SettingsDoc = snap.exists ? fromSnapshot<SettingsDoc & { id: string }>(snap) : {};
  return {
    maxUploadBytes: data.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES,
    updatedAt: data.updatedAt ?? null,
    updatedByName: data.updatedByName ?? null,
  };
}

export async function updateSettings(user: SessionUser, input: UpdateSettingsInput): Promise<AppSettings> {
  await settingsDoc().set({ ...input, updatedAt: new Date(), updatedBy: user.uid, updatedByName: user.displayName }, { merge: true });
  await recordAction(user, "settings_changed", `vừa đổi dung lượng video tối đa thành ${formatBytes(input.maxUploadBytes)}`, "/settings");
  return getSettings();
}

/** Throws a user-facing error when a video is over the limit set in Settings. */
export async function assertUploadSize(sizeBytes: number, name?: string): Promise<void> {
  const { maxUploadBytes } = await getSettings();
  if (sizeBytes > maxUploadBytes) {
    throw new ApiError(400, `${name ? `“${name}”` : "Video này"} có dung lượng ${formatBytes(sizeBytes)}, vượt giới hạn ${formatBytes(maxUploadBytes)} đặt trong Cài đặt.`);
  }
}
