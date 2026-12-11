"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, inMemoryPersistence, setPersistence, signInWithPopup, signOut } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

function clientAuth() {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return getAuth(app);
}

/**
 * Google popup sign-in that returns a fresh ID token.
 * The browser keeps no Firebase session of its own (in-memory persistence, signed out right after):
 * the httpOnly session cookie set by /api/auth/session is the only session.
 */
export async function signInWithGoogleForIdToken(): Promise<string> {
  const auth = clientAuth();
  await setPersistence(auth, inMemoryPersistence);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider);
  try {
    return await credential.user.getIdToken();
  } finally {
    await signOut(auth);
  }
}

const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

/**
 * Google OAuth access token with the drive.file scope (non-sensitive: only files the user picks).
 * Short-lived (~1 h) and used right away by the Picker and the import route; never stored.
 */
export async function getDriveAccessToken(loginHint: string): Promise<string> {
  const auth = clientAuth();
  await setPersistence(auth, inMemoryPersistence);
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_FILE_SCOPE);
  provider.setCustomParameters({ login_hint: loginHint });
  const result = await signInWithPopup(auth, provider);
  await signOut(auth);
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if (!token) throw new Error("Google didn't grant Drive access. Try again and allow access to the file.");
  return token;
}
