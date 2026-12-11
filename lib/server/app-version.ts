import "server-only";
import { adminRtdb } from "@/lib/firebase/admin";
import { APP_VERSION, APP_VERSION_PATH, isNewerVersion } from "@/lib/version";

const PUBLISH_TIMEOUT_MS = 3_000;

/**
 * Announces this build as the newest version, so open tabs on older builds offer a reload.
 * Production only (preview deployments must not prompt the team), and only forward: an older
 * deployment's instance starting late never moves the value back.
 */
export async function publishAppVersion(): Promise<void> {
  if (process.env.VERCEL_ENV !== "production" || !APP_VERSION) return;
  const db = adminRtdb();
  if (!db) return;
  const write = db
    .ref(APP_VERSION_PATH)
    .transaction((current: string | null) => (!current || isNewerVersion(APP_VERSION, current) ? APP_VERSION : undefined))
    .then(
      () => undefined,
      (err) => console.error("[app-version] couldn't publish the version", err),
    );
  // Server start waits for this; don't let a slow database hold up the first request.
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, PUBLISH_TIMEOUT_MS).unref());
  await Promise.race([write, timeout]);
}
