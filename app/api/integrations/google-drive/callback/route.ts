import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError, withUser } from "@/lib/server/api";
import { CALLBACK_PATH, completeDriveLink } from "@/lib/server/google-drive-link";
import { decodeState, returnUrl, STATE_COOKIE, stateCookieOptions } from "../oauth-state";

/** Google redirects here after consent. Checks the CSRF state, stores the link, returns the user. */
export const GET = withUser(async (request, user) => {
  const url = new URL(request.url);
  const saved = decodeState((await cookies()).get(STATE_COOKIE)?.value);
  const next = saved?.next ?? "/settings";

  let outcome: "linked" | "denied" | "failed";
  if (!saved || saved.state !== url.searchParams.get("state")) {
    outcome = "failed";
  } else if (url.searchParams.get("error") || !url.searchParams.get("code")) {
    outcome = "denied"; // user pressed Cancel on Google's screen
  } else {
    try {
      await completeDriveLink(user.uid, url.searchParams.get("code")!, url.origin + CALLBACK_PATH);
      outcome = "linked";
    } catch (err) {
      // 400 = the Drive permission box was unticked on Google's screen.
      outcome = err instanceof ApiError && err.status === 400 ? "denied" : "failed";
      if (outcome === "failed") console.error("[google-drive] link failed", err);
    }
  }

  const response = NextResponse.redirect(returnUrl(url.origin, next, outcome));
  response.cookies.set(STATE_COOKIE, "", { ...stateCookieOptions, maxAge: 0 });
  return response;
});
