import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { syncFromSheet } from "@/lib/server/drive-archive";

/** Pulls edits made in the archive sheet back into the app (and the Drive files). */
export const POST = withUser(async (_request, user) => NextResponse.json(await syncFromSheet(user)));
