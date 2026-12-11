import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getDatabaseWithUrl } from "firebase-admin/database";
import { getFirestore } from "firebase-admin/firestore";
import { optionalEnv, requireEnv } from "@/lib/server/env";

function adminApp(): App {
  // Reuse the app across hot reloads and route invocations.
  return (
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId: requireEnv("FIREBASE_ADMIN_PROJECT_ID"),
        clientEmail: requireEnv("FIREBASE_ADMIN_CLIENT_EMAIL"),
        // Env files store the key on one line with literal "\n".
        privateKey: requireEnv("FIREBASE_ADMIN_PRIVATE_KEY").replace(/\\n/g, "\n"),
      }),
    })
  );
}

export const adminAuth = () => getAuth(adminApp());
export const adminDb = () => getFirestore(adminApp());

/** Realtime Database (chat, latest action), or null when NEXT_PUBLIC_FIREBASE_DATABASE_URL isn't set. */
export function adminRtdb() {
  const url = optionalEnv("NEXT_PUBLIC_FIREBASE_DATABASE_URL");
  return url ? getDatabaseWithUrl(url, adminApp()) : null;
}
