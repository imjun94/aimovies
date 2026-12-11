import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError, withUser } from "@/lib/server/api";
import { linkArchiveDrive } from "@/lib/server/drive-archive";
import { CALLBACK_PATH, completeDriveLink, userDrive } from "@/lib/server/google-drive-link";
import { decodeState, returnUrl, STATE_COOKIE, stateCookieOptions } from "../oauth-state";

/** Google redirects here after consent. Checks the CSRF state, stores the link, returns the user. */
export const GET = withUser(async (request, user) => {
  const url = new URL(request.url);
  const saved = decodeState((await cookies()).get(STATE_COOKIE)?.value);
  const next = saved?.next ?? "/settings";
  const target = saved?.target ?? "user";

  let outcome: "linked" | "denied" | "failed";
  if (!saved || saved.state !== url.searchParams.get("state")) {
    outcome = "failed";
  } else if (url.searchParams.get("error") || !url.searchParams.get("code")) {
    outcome = "denied"; // user pressed Cancel on Google's screen
  } else {
    const code = url.searchParams.get("code")!;
    const redirectUri = url.origin + CALLBACK_PATH;
    try {
      if (target === "archive") await linkArchiveDrive(user, code, redirectUri);
      else await completeDriveLink(userDrive(user.uid), code, redirectUri);
      outcome = "linked";
    } catch (err) {
      // 400 = the Drive permission box was unticked on Google's screen.
      outcome = err instanceof ApiError && err.status === 400 ? "denied" : "failed";
      if (outcome === "failed") console.error(`[google-drive] ${target} link failed`, err);
    }
  }

  const response = NextResponse.redirect(returnUrl(url.origin, next, target, outcome));
  response.cookies.set(STATE_COOKIE, "", { ...stateCookieOptions, maxAge: 0 });
  return response;
});
