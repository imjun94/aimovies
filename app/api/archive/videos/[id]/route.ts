import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { deleteArchiveUpload } from "@/lib/server/drive-archive";

/** Removes an upload that never finished. */
export const DELETE = withUser(async (_request, _user, ctx: RouteContext<"/api/archive/videos/[id]">) => {
  await deleteArchiveUpload((await ctx.params).id);
  return NextResponse.json({ ok: true });
});
