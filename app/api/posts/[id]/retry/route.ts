import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { retryPost } from "@/lib/server/posts";

/** Re-submits the failed platforms only. */
export const POST = withUser(async (_request, _user, ctx: RouteContext<"/api/posts/[id]/retry">) =>
  NextResponse.json(await retryPost((await ctx.params).id)),
);
