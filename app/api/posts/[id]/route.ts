import { NextResponse } from "next/server";
import { assertSuperAdmin, withUser } from "@/lib/server/api";
import { deletePost, getPostDetail } from "@/lib/server/posts";

type Ctx = RouteContext<"/api/posts/[id]">;

export const GET = withUser(async (_request, _user, ctx: Ctx) => NextResponse.json(await getPostDetail((await ctx.params).id)));

/** Super admins only. Removes the post from the app's history; what's published on the platforms stays. */
export const DELETE = withUser(async (_request, user, ctx: Ctx) => {
  assertSuperAdmin(user);
  await deletePost((await ctx.params).id);
  return NextResponse.json({ ok: true });
});
