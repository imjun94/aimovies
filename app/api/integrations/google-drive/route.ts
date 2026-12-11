import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { unlinkDrive } from "@/lib/server/google-drive-link";

/** Unlink: revoke the grant at Google and forget the refresh token. */
export const DELETE = withUser(async (_request, user) => {
  await unlinkDrive(user.uid);
  return NextResponse.json({ ok: true });
});
