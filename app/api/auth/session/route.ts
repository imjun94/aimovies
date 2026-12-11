import { NextResponse, type NextRequest } from "next/server";
import { isEmailAllowed } from "@/lib/auth/allowlist";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/config";
import { upsertUserFromToken } from "@/lib/auth/users";
import { adminAuth } from "@/lib/firebase/admin";

/** Only mint a session from a fresh sign-in, as Firebase recommends. */
const MAX_SIGN_IN_AGE_SECONDS = 5 * 60;

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/**
 * POST { idToken } after Google sign-in.
 * 200 → session cookie set · 401 → bad or stale token · 403 → email not in the allowlist.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { idToken?: unknown } | null;
  if (typeof body?.idToken !== "string") {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  let auth;
  try {
    auth = adminAuth();
  } catch (err) {
    console.error("[auth/session] Firebase Admin is not configured", err);
    return NextResponse.json({ error: "server_config" }, { status: 500 });
  }

  let token;
  try {
    token = await auth.verifyIdToken(body.idToken, true);
  } catch (err) {
    console.error("[auth/session] ID token rejected", err);
    return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  }
  if (Date.now() / 1000 - token.auth_time > MAX_SIGN_IN_AGE_SECONDS) {
    return NextResponse.json({ error: "stale_sign_in" }, { status: 401 });
  }

  try {
    if (!token.email || !token.email_verified || !(await isEmailAllowed(token.email))) {
      return NextResponse.json({ error: "not_allowed", email: token.email ?? null }, { status: 403 });
    }
    await upsertUserFromToken(token);
    const sessionCookie = await auth.createSessionCookie(body.idToken, { expiresIn: SESSION_MAX_AGE_SECONDS * 1000 });

    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, sessionCookie, { ...cookieOptions, maxAge: SESSION_MAX_AGE_SECONDS });
    return response;
  } catch (err) {
    console.error("[auth/session] Failed to create the session", err);
    return NextResponse.json({ error: "session_failed" }, { status: 500 });
  }
}

/** Sign out: clear the session cookie. */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
