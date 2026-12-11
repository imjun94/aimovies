import { NextResponse } from "next/server";
import { parseJson, withUser } from "@/lib/server/api";
import { createArchiveUpload, listArchiveVideos } from "@/lib/server/drive-archive";
import { archiveUploadSchema } from "@/lib/schemas";

export const GET = withUser(async () => NextResponse.json(await listArchiveVideos()));

/** Creates the video doc and a resumable Google Drive upload session for the browser. */
export const POST = withUser(async (request, user) =>
  NextResponse.json(await createArchiveUpload(user, await parseJson(request, archiveUploadSchema), new URL(request.url).origin)),
);
