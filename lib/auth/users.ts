import "server-only";
import type { DecodedIdToken } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { USERS_COLLECTION } from "./config";

/**
 * Creates or refreshes users/{uid} from the verified Google token.
 * createdAt is written once; profile fields and lastLoginAt on every sign-in.
 */
export async function upsertUserFromToken(token: DecodedIdToken): Promise<void> {
  const ref = adminDb().collection(USERS_COLLECTION).doc(token.uid);
  await adminDb().runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const profile = {
      uid: token.uid,
      email: token.email ?? null,
      displayName: (token.name as string | undefined) ?? null,
      photoURL: (token.picture as string | undefined) ?? null,
      provider: token.firebase.sign_in_provider,
      lastLoginAt: FieldValue.serverTimestamp(),
    };
    if (existing.exists) {
      tx.update(ref, { ...profile, loginCount: FieldValue.increment(1) });
    } else {
      tx.set(ref, { ...profile, loginCount: 1, createdAt: FieldValue.serverTimestamp() });
    }
  });
}
