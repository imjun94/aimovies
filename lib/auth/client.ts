"use client";

import { signInWithGoogleForIdToken } from "@/lib/firebase/client";

export type SignInResult = { status: "ok" } | { status: "not_allowed"; email: string | null } | { status: "cancelled" } | { status: "error"; message: string };

const CANCELLED_CODES = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"]);

/** Firebase project setup problems, shown so the cause is obvious during setup. */
const SETUP_HINTS: Record<string, string> = {
  "auth/configuration-not-found": "Firebase Authentication isn't set up: open Authentication in the Firebase console and click Get started.",
  "auth/operation-not-allowed": "The Google provider is off: enable it in Firebase console → Authentication → Sign-in method.",
  "auth/unauthorized-domain": "Add this domain in Firebase console → Authentication → Settings → Authorized domains.",
  "auth/invalid-api-key": "Check NEXT_PUBLIC_FIREBASE_API_KEY in .env.local.",
};

export async function signIn(): Promise<SignInResult> {
  let idToken: string;
  try {
    idToken = await signInWithGoogleForIdToken();
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code && CANCELLED_CODES.has(code)) return { status: "cancelled" };
    if (code === "auth/popup-blocked") return { status: "error", message: "The sign-in popup was blocked. Allow popups for this site and try again." };
    console.error("Google sign-in failed", err);
    const hint = code ? SETUP_HINTS[code] : undefined;
    return { status: "error", message: `Google sign-in failed${code ? ` (${code})` : ""}. ${hint ?? "Please try again."}` };
  }

  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (res.ok) return { status: "ok" };
  if (res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as { email?: string | null };
    return { status: "not_allowed", email: body.email ?? null };
  }
  const { error } = (await res.json().catch(() => ({}))) as { error?: string };
  const hint = (error && SESSION_HINTS[error]) ?? "Please try again.";
  return { status: "error", message: `Couldn't start your session (${error ?? `HTTP ${res.status}`}). ${hint}` };
}

/** What each `/api/auth/session` failure means; details are in the server log. */
const SESSION_HINTS: Record<string, string> = {
  server_config: "The server's Firebase Admin credentials (FIREBASE_ADMIN_*) are missing or invalid.",
  invalid_token: "The server rejected the Google sign-in. Check that the server's Firebase project matches NEXT_PUBLIC_FIREBASE_PROJECT_ID.",
  stale_sign_in: "The sign-in took too long. Please try again.",
  session_failed: "The server couldn't reach Firestore or create the session. Check the server log.",
};

export async function signOutSession(): Promise<void> {
  await fetch("/api/auth/session", { method: "DELETE" });
}
