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

/** Which Drive is being linked: the user's own, or the team's archive account. */
export type LinkTarget = "user" | "archive";
export const parseTarget = (value: string | null): LinkTarget => (value === "archive" ? "archive" : "user");

export const encodeState = (state: string, next: string, target: LinkTarget) => `${state}|${encodeURIComponent(next)}|${target}`;

export function decodeState(cookie: string | undefined): { state: string; next: string; target: LinkTarget } | null {
  const [state, next, target] = cookie?.split("|") ?? [];
  return state ? { state, next: safeNextPath(next ? decodeURIComponent(next) : null), target: parseTarget(target ?? null) } : null;
}

/**
 * Back to where the user started, with ?drive=<outcome> (own Drive) or ?drive-archive=<outcome>
 * (team archive) for the page to show a message.
 */
export function returnUrl(origin: string, next: string, target: LinkTarget, outcome: "linked" | "denied" | "failed"): URL {
  const url = new URL(next, origin);
  url.searchParams.set(target === "archive" ? "drive-archive" : "drive", outcome);
  return url;
}
