import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { getPostDetail } from "@/lib/server/posts";

export const GET = withUser(async (_request, _user, ctx: RouteContext<"/api/posts/[id]">) =>
  NextResponse.json(await getPostDetail((await ctx.params).id)),
);
