import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { getDriveLink, isDriveLinkAvailable, userDrive } from "@/lib/server/google-drive-link";
import type { Integrations } from "@/lib/types";

/** The signed-in user's linked services. */
export const GET = withUser(async (_request, user) => {
  const available = isDriveLinkAvailable();
  const body: Integrations = { googleDriveAvailable: available, googleDrive: available ? await getDriveLink(userDrive(user.uid)) : null };
  return NextResponse.json(body);
});
