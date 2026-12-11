import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth } from "@/lib/firebase/admin";
import { accessFor } from "./allowlist";
import { SESSION_COOKIE } from "./config";

/** The narrow user shape handed to the client. */
export interface SessionUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  /** Can delete videos and posts (config/access "super-admin-emails"). */
  isSuperAdmin: boolean;
}

type SessionResult = { status: "ok"; user: SessionUser } | { status: "signed_out" } | { status: "not_allowed"; email: string };

/**
 * Data access layer: the secure check behind proxy.ts's optimistic cookie check.
 * Verifies the Firebase session cookie (including revocation) and re-checks the allowlist.
 */
export async function readSession(): Promise<SessionResult> {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!cookie) return { status: "signed_out" };

  // Verifying checks expiry against the current time (and calls Firebase), so it must
  // run per request, never in a prerender or partial prefetch where cookies() can resolve.
  await io();

  const auth = adminAuth(); // outside try: missing config should fail loudly, not look like "signed out"
  let token;
  try {
    token = await auth.verifySessionCookie(cookie, true);
  } catch {
    return { status: "signed_out" };
  }
  const access = await accessFor(token.email);
  if (!token.email || access === "none") {
    return { status: "not_allowed", email: token.email ?? "" };
  }
  return {
    status: "ok",
    user: {
      uid: token.uid,
      email: token.email,
      displayName: (token.name as string | undefined) ?? token.email,
      photoURL: (token.picture as string | undefined) ?? null,
      isSuperAdmin: access === "super_admin",
    },
  };
}

/** For pages and layouts: returns the user or redirects away. */
export async function requireUser(): Promise<SessionUser> {
  const session = await readSession();
  if (session.status === "signed_out") redirect("/login");
  if (session.status === "not_allowed") redirect(`/pending?email=${encodeURIComponent(session.email)}`);
  return session.user;
}
