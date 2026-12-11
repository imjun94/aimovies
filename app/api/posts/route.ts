import { NextResponse } from "next/server";
import { parseJson, withUser } from "@/lib/server/api";
import { createPost, listPosts } from "@/lib/server/posts";
import { createPostSchema } from "@/lib/schemas";

export const GET = withUser(async (request) => {
  const videoId = new URL(request.url).searchParams.get("videoId") ?? undefined;
  return NextResponse.json(await listPosts({ videoId }));
});

/** Creates a post and submits it to Upload-Post. */
export const POST = withUser(async (request, user) => NextResponse.json(await createPost(user, await parseJson(request, createPostSchema))));
