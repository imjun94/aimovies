import { NextResponse } from "next/server";
import { ApiError, assertSuperAdmin, parseJson, withUser } from "@/lib/server/api";
import { getVideo, removeFromLibrary, updateVideo } from "@/lib/server/videos";
import { updateVideoSchema } from "@/lib/schemas";

type Ctx = RouteContext<"/api/videos/[id]">;

export const GET = withUser(async (_request, _user, ctx: Ctx) => {
  const video = await getVideo((await ctx.params).id);
  if (!video) throw new ApiError(404, "Không tìm thấy video.");
  return NextResponse.json(video);
});

export const PATCH = withUser(async (request, _user, ctx: Ctx) =>
  NextResponse.json(await updateVideo((await ctx.params).id, await parseJson(request, updateVideoSchema))),
);

export const DELETE = withUser(async (_request, user, ctx: Ctx) => {
  assertSuperAdmin(user);
  await removeFromLibrary((await ctx.params).id);
  return NextResponse.json({ ok: true });
});
