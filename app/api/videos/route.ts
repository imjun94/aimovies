import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { listLibraryVideos } from "@/lib/server/videos";

/** Library videos (retention = library). */
export const GET = withUser(async () => NextResponse.json(await listLibraryVideos()));
