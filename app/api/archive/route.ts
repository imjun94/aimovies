import { NextResponse } from "next/server";
import { recordAction } from "@/lib/server/activity";
import { withUser } from "@/lib/server/api";
import { getDriveArchive } from "@/lib/server/drive-archive";
import { ARCHIVE_DRIVE, unlinkDrive } from "@/lib/server/google-drive-link";

/** The team's archive Drive: linked account, folder and sheet links. */
export const GET = withUser(async () => NextResponse.json(await getDriveArchive()));

/** Unlink the archive account. Files, folder and sheet stay in that Drive. */
export const DELETE = withUser(async (_request, user) => {
  await unlinkDrive(ARCHIVE_DRIVE);
  await recordAction(user, "settings_changed", "vừa huỷ liên kết Kho Drive", "/settings");
  return NextResponse.json(await getDriveArchive());
});
