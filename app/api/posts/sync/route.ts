import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { syncOpenPosts } from "@/lib/server/posts";

/** Browser polling from the Posts page: sync open posts not checked in the last 20 s. */
export const POST = withUser(async () => NextResponse.json({ synced: await syncOpenPosts({ staleAfterMs: 20_000, limit: 10 }) }));
