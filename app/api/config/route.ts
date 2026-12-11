import { NextResponse } from "next/server";
import { withUser } from "@/lib/server/api";
import { getAppConfig } from "@/lib/server/posts";

export const GET = withUser(async () => NextResponse.json(await getAppConfig()));
