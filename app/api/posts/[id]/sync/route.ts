import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { syncPost } from "@/lib/server/posts";

export const POST = withUser(async (_request, _user, ctx: RouteContext<"/api/posts/[id]/sync">) =>
  NextResponse.json(await syncPost((await ctx.params).id)),
);
