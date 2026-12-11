import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { completeUpload } from "@/lib/server/videos";

export const POST = withUser(async (_request, _user, ctx: RouteContext<"/api/videos/[id]/complete">) =>
  NextResponse.json(await completeUpload((await ctx.params).id)),
);
