import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/auth/config";
import { errorJson, withUser } from "@/lib/server/api";
import { CALLBACK_PATH, driveAuthUrl, isDriveLinkAvailable } from "@/lib/server/google-drive-link";
import { encodeState, parseTarget, STATE_COOKIE, stateCookieOptions } from "../oauth-state";

/**
 * Starts linking: redirect to Google's consent screen. `?next=` is where to come back to;
 * `?target=archive` links the team's archive Drive instead of the user's own.
 */
export const GET = withUser(async (request, user) => {
  if (!isDriveLinkAvailable()) return errorJson(503, "Tính năng liên kết Google Drive chưa được cấu hình trên server.");
  const url = new URL(request.url);
  const target = parseTarget(url.searchParams.get("target"));
  const state = randomBytes(24).toString("base64url");
  // The archive is usually a separate team account, so let Google ask which account to use.
  const loginHint = target === "user" ? user.email : null;
  const response = NextResponse.redirect(driveAuthUrl({ redirectUri: url.origin + CALLBACK_PATH, state, loginHint }));
  response.cookies.set(STATE_COOKIE, encodeState(state, safeNextPath(url.searchParams.get("next") ?? "/settings"), target), stateCookieOptions);
  return response;
});
