/** Shared by proxy.ts, route handlers and the data access layer. No server-only imports here. */

export const SESSION_COOKIE = "__session";

/** Firebase session cookies can last 5 minutes to 14 days. */
export const SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60;

/**
 * Firestore document holding the sign-in allowlist: { "admin-emails": string[], "super-admin-emails": string[] }.
 * Super admins can also sign in, and only they can delete videos and posts.
 */
export const ALLOWLIST_DOC = { collection: "config", id: "access", field: "admin-emails", superAdminField: "super-admin-emails" } as const;

export const USERS_COLLECTION = "users";

/** Routes reachable without a session. */
export const PUBLIC_PATHS = ["/login", "/pending"];

/** Only allow same-site relative paths after sign-in, to avoid open redirects. */
export function safeNextPath(next: string | null | undefined): string {
  // "/\\host" is treated like "//host" by browsers, so reject both.
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/library";
}
