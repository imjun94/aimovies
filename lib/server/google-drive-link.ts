import "server-only";
import { USERS_COLLECTION } from "@/lib/auth/config";
import { adminDb } from "@/lib/firebase/admin";
import type { DriveLink } from "@/lib/types";
import { ApiError } from "./api";
import { optionalEnv, requireEnv } from "./env";
import { hasEncryptionKey, open, seal } from "./secret-box";

/**
 * Linked Google Drive accounts. Someone grants the drive.file scope once (OAuth with offline
 * access), the server keeps the refresh token, and later Drive calls get a short-lived access
 * token from it, without a Google popup. Two kinds of link share this flow:
 *
 * - a user's own Drive ("Linked services"), used to pick videos to import;
 * - the team's archive Drive ("Drive archive"), one account for everyone, where the archive
 *   page uploads videos and keeps the Google Sheet log.
 *
 * The OAuth client must belong to the same Google Cloud project as Firebase: drive.file grants
 * from the Picker are tied to that project (the Picker's appId).
 */

export const DRIVE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/drive.file"];
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
export const CALLBACK_PATH = "/api/integrations/google-drive/callback";

export type DriveOwner = { kind: "user"; uid: string } | { kind: "archive" };
export const userDrive = (uid: string): DriveOwner => ({ kind: "user", uid });
export const ARCHIVE_DRIVE: DriveOwner = { kind: "archive" };

const linkDoc = (owner: DriveOwner) =>
  owner.kind === "user"
    ? adminDb().collection(USERS_COLLECTION).doc(owner.uid).collection("integrations").doc("google-drive")
    : adminDb().collection("config").doc("drive-archive-link");

interface StoredLink {
  email: string;
  linkedAt: string;
  scope: string;
  refreshToken: string; // sealed
}

export const isDriveLinkAvailable = () => !!optionalEnv("GOOGLE_OAUTH_CLIENT_ID") && !!optionalEnv("GOOGLE_OAUTH_CLIENT_SECRET") && hasEncryptionKey();

/** `loginHint` pre-selects the user's own account; without it Google asks which account to use. */
export function driveAuthUrl({ redirectUri, state, loginHint }: { redirectUri: string; state: string; loginHint: string | null }): string {
  const params = new URLSearchParams({
    client_id: requireEnv("GOOGLE_OAUTH_CLIENT_ID"),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: DRIVE_SCOPES.join(" "),
    access_type: "offline",
    // Always show consent so Google returns a refresh token, even if the user linked before.
    prompt: loginHint ? "consent" : "select_account consent",
    include_granted_scopes: "true",
    state,
  });
  if (loginHint) params.set("login_hint", loginHint);
  return `${AUTH_URL}?${params}`;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: requireEnv("GOOGLE_OAUTH_CLIENT_ID"), client_secret: requireEnv("GOOGLE_OAUTH_CLIENT_SECRET"), ...params }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok) {
    const err = new Error(`Google token endpoint: ${data.error ?? res.status} ${data.error_description ?? ""}`.trim()) as Error & { oauthError?: string };
    err.oauthError = data.error;
    throw err;
  }
  return data;
}

/** The email claim of the ID token that came straight from Google's token endpoint over TLS. */
function emailFromIdToken(idToken: string | undefined): string {
  const payload = idToken?.split(".")[1];
  if (!payload) return "";
  return (JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { email?: string }).email ?? "";
}

/** OAuth callback: swap the code for tokens and store the refresh token for this owner. */
export async function completeDriveLink(owner: DriveOwner, code: string, redirectUri: string): Promise<DriveLink> {
  const tokens = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  if (!tokens.scope?.split(" ").includes("https://www.googleapis.com/auth/drive.file")) {
    throw new ApiError(400, "Chưa được cấp quyền truy cập Google Drive. Hãy liên kết lại và đánh dấu quyền Drive.");
  }
  if (!tokens.refresh_token) throw new ApiError(502, "Google không trả về refresh token. Hãy gỡ app khỏi tài khoản Google của bạn rồi thử lại.");

  const link: DriveLink = { email: emailFromIdToken(tokens.id_token), linkedAt: new Date().toISOString() };
  // Overwrite any older link. Don't revoke the old token: Google revokes the whole grant for
  // this client, which would also kill the token we just received.
  await linkDoc(owner).set({ ...link, scope: tokens.scope, refreshToken: seal(tokens.refresh_token) } satisfies StoredLink);
  return link;
}

export async function getDriveLink(owner: DriveOwner): Promise<DriveLink | null> {
  const snap = await linkDoc(owner).get();
  if (!snap.exists) return null;
  const { email, linkedAt } = snap.data() as StoredLink; // all strings, nothing to convert
  return { email, linkedAt };
}

const NOT_LINKED: Record<DriveOwner["kind"], string> = {
  user: "Hãy liên kết Google Drive của bạn trong Cài đặt trước.",
  archive: "Hãy liên kết Kho Drive của team trong Cài đặt trước.",
};

/** A fresh access token for a linked Drive. Removes the link if Google revoked it. */
export async function driveAccessToken(owner: DriveOwner): Promise<{ accessToken: string; expiresAt: string }> {
  const snap = await linkDoc(owner).get();
  if (!snap.exists) throw new ApiError(409, NOT_LINKED[owner.kind]);
  try {
    const tokens = await tokenRequest({ grant_type: "refresh_token", refresh_token: open(snap.get("refreshToken") as string) });
    return { accessToken: tokens.access_token, expiresAt: new Date(Date.now() + tokens.expires_in * 1000).toISOString() };
  } catch (err) {
    if ((err as { oauthError?: string }).oauthError === "invalid_grant") {
      await linkDoc(owner).delete();
      throw new ApiError(409, `Quyền truy cập Google Drive đã bị gỡ hoặc hết hạn. ${NOT_LINKED[owner.kind]}`);
    }
    console.error(err);
    throw new ApiError(502, "Không truy cập được Google Drive. Vui lòng thử lại.");
  }
}

async function revoke(token: string): Promise<void> {
  await fetch(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, { method: "POST", cache: "no-store" }).catch((err) => console.error("Drive token revoke failed", err));
}

/**
 * Forget a link. Revoking at Google ends every grant that Google account gave this app, so a
 * personal unlink skips the revoke when the same account is the team's archive Drive, and the
 * archive is never revoked (someone may use that account as their own Drive too).
 */
export async function unlinkDrive(owner: DriveOwner): Promise<void> {
  const snap = await linkDoc(owner).get();
  if (!snap.exists) return;
  const archive = owner.kind === "user" ? await getDriveLink(ARCHIVE_DRIVE) : null;
  if (owner.kind === "user" && archive?.email !== snap.get("email")) await revoke(open(snap.get("refreshToken") as string));
  await linkDoc(owner).delete();
}
