import { NextResponse } from "next/server";
import { parseJson, withUser } from "@/lib/server/api";
import { importFromDrive } from "@/lib/server/videos";
import { importDriveSchema } from "@/lib/schemas";

/** One Drive file per request, streamed into R2. 300 s is the Vercel Hobby limit; Pro allows up to 800. */
export const maxDuration = 300;

export const POST = withUser(async (request, user) => NextResponse.json(await importFromDrive(user, await parseJson(request, importDriveSchema))));
