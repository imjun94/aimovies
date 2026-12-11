import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { withUser } from "@/lib/server/api";

/**
 * Firebase custom token for the chat (Realtime Database). Only allow-listed users get one
 * (withUser), and the `chat` claim is what the database rules check.
 */
export const POST = withUser(async (_request, user) =>
  NextResponse.json({ token: await adminAuth().createCustomToken(user.uid, { chat: true }) }, { headers: { "Cache-Control": "no-store" } }),
);
