import { NextResponse } from "next/server";
import { errorJson, handleErrors } from "@/lib/server/api";
import { requireEnv } from "@/lib/server/env";
import { cleanupTemporaryVideos, syncOpenPosts } from "@/lib/server/posts";
import { sweepStaleVideos } from "@/lib/server/videos";

export const maxDuration = 300;

/**
 * Background jobs (architecture §10), called by Vercel Cron or an external cron with
 * `Authorization: Bearer <CRON_SECRET>`: sync open posts, delete finished temporary videos,
 * drop composer uploads that were never posted.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${requireEnv("CRON_SECRET")}`) return errorJson(401, "Unauthorized");
  return handleErrors(async () => {
    const synced = await syncOpenPosts({ staleAfterMs: 5 * 60_000, limit: 50 });
    const temporaryDeleted = await cleanupTemporaryVideos();
    const stale = await sweepStaleVideos();
    return NextResponse.json({ synced, temporaryDeleted, ...stale });
  });
}
