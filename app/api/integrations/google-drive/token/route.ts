import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { driveAccessToken } from "@/lib/server/google-drive-link";

/** A short-lived Drive access token for the Google Picker in the browser. */
export const POST = withUser(async (_request, user) => NextResponse.json(await driveAccessToken(user.uid), { headers: { "Cache-Control": "no-store" } }));
