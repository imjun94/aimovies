import { NextResponse } from "next/server";
import { USERS_COLLECTION } from "@/lib/auth/config";
import { allowedEmails, normalizeEmail } from "@/lib/auth/allowlist";
import type { ChatUser } from "@/lib/chat/model";
import { adminDb } from "@/lib/firebase/admin";
import { withUser } from "@/lib/server/api";

/** Everyone who can chat: allow-listed people who have signed in at least once. */
export const GET = withUser(async () => {
  const [snap, allowed] = await Promise.all([adminDb().collection(USERS_COLLECTION).get(), allowedEmails()]);
  const users: ChatUser[] = snap.docs
    .map((d) => d.data() as { email?: string | null; displayName?: string | null; photoURL?: string | null })
    .flatMap((u, i) => {
      const email = u.email ?? "";
      if (!email || !allowed.has(normalizeEmail(email))) return [];
      return [{ uid: snap.docs[i].id, email, displayName: u.displayName || email.split("@")[0], photoURL: u.photoURL ?? null }];
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  return NextResponse.json(users);
});
