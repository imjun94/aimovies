import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { getPlayUrl } from "@/lib/server/videos";

/** Short-lived presigned GET for the preview player. */
export const GET = withUser(async (_request, _user, ctx: RouteContext<"/api/videos/[id]/play-url">) =>
  NextResponse.json({ url: await getPlayUrl((await ctx.params).id) }),
);
