import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/auth/config";
import { errorJson, withUser } from "@/lib/server/api";
import { CALLBACK_PATH, driveAuthUrl, isDriveLinkAvailable } from "@/lib/server/google-drive-link";
import { encodeState, STATE_COOKIE, stateCookieOptions } from "../oauth-state";

/** Starts linking: redirect to Google's consent screen. `?next=` is where to come back to. */
export const GET = withUser(async (request, user) => {
  if (!isDriveLinkAvailable()) return errorJson(503, "Google Drive linking isn't configured on the server.");
  const url = new URL(request.url);
  const state = randomBytes(24).toString("base64url");
  const response = NextResponse.redirect(driveAuthUrl({ redirectUri: url.origin + CALLBACK_PATH, state, loginHint: user.email }));
  response.cookies.set(STATE_COOKIE, encodeState(state, safeNextPath(url.searchParams.get("next") ?? "/settings")), stateCookieOptions);
  return response;
});
