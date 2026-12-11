import { NextResponse, type NextRequest } from "next/server";
import { PUBLIC_PATHS, SESSION_COOKIE } from "@/lib/auth/config";

/**
 * Optimistic check: only looks for the session cookie, no Firebase calls.
 * The real verification (signature, revocation, allowlist) runs in lib/auth/session.ts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  if (request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except the session endpoint, cron, Next.js internals and static files.
  // /api/cron/ authenticates with CRON_SECRET instead of a session cookie.
  matcher: ["/((?!api/auth/|api/cron/|_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)"],
};
