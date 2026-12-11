import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { completeArchiveUpload } from "@/lib/server/drive-archive";

/** After the last chunk: confirm the file is in Drive and log it in the sheet (also retries the sheet row). */
export const POST = withUser(async (_request, _user, ctx: RouteContext<"/api/archive/videos/[id]/complete">) =>
  NextResponse.json(await completeArchiveUpload((await ctx.params).id)),
);
