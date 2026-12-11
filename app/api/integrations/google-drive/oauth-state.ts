import "server-only";
import { safeNextPath } from "@/lib/auth/config";

/** CSRF state for the Drive link flow, kept in a short-lived httpOnly cookie between connect and callback. */
export const STATE_COOKIE = "gdrive_oauth";
export const stateCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const, // sent on Google's top-level redirect back to the callback
  path: "/api/integrations/google-drive",
  maxAge: 10 * 60,
};

export const encodeState = (state: string, next: string) => `${state}|${encodeURIComponent(next)}`;

export function decodeState(cookie: string | undefined): { state: string; next: string } | null {
  const [state, next] = cookie?.split("|") ?? [];
  return state ? { state, next: safeNextPath(next ? decodeURIComponent(next) : null) } : null;
}

/** Back to where the user started, with ?drive=<outcome> for the page to show a message. */
export function returnUrl(origin: string, next: string, outcome: "linked" | "denied" | "failed"): URL {
  const url = new URL(next, origin);
  url.searchParams.set("drive", outcome);
  return url;
}
