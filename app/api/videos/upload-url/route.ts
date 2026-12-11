import { NextResponse } from "next/server";
import { parseJson, withUser } from "@/lib/server/api";
import { createUpload } from "@/lib/server/videos";
import { uploadUrlSchema } from "@/lib/schemas";

/** Creates the video doc and a presigned R2 PUT URL for the browser. */
export const POST = withUser(async (request, user) => NextResponse.json(await createUpload(user, await parseJson(request, uploadUrlSchema))));
