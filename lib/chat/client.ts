"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, inMemoryPersistence, setPersistence, signInWithCustomToken } from "firebase/auth";
import { getDatabase, goOffline, goOnline, onDisconnect, onValue, push, ref, remove, serverTimestamp, set, type Database, type DatabaseReference } from "firebase/database";
import { apiFetch } from "@/lib/client/api";
import { MAX_MESSAGE_LENGTH, MESSAGES_PATH } from "./model";

/**
 * The chat runs on its own Firebase app instance, signed in with a custom token from
 * /api/chat/token (in memory, per tab). The Google sign-in app keeps no session of its own,
 * so the two never interfere.
 */
const APP_NAME = "chat";
export const isChatConfigured = !!process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
};

/** Tells the other tabs that this browser signed out, so they drop their presence too. */
const SIGN_OUT_CHANNEL = "gu-chat";

export interface ChatConnection {
  db: Database;
  uid: string;
}

/** Signs in to the chat database and marks this tab online until it closes or disconnects. */
async function open(onSignedOutElsewhere: () => void): Promise<ChatConnection & { close: () => Promise<void> }> {
  const app: FirebaseApp = getApps().find((a) => a.name === APP_NAME) ?? initializeApp(firebaseConfig, APP_NAME);
  const auth = getAuth(app);
  await setPersistence(auth, inMemoryPersistence);
  const { token } = await apiFetch<{ token: string }>("/api/chat/token", { method: "POST" });
  const { user } = await signInWithCustomToken(auth, token);
  const db = getDatabase(app);
  goOnline(db);

  // One entry per tab: a fresh one on every (re)connect, removed by the server when the
  // connection drops. The user is online while any entry exists.
  let entry: DatabaseReference | null = null;
  const stopConnected = onValue(ref(db, ".info/connected"), (snap) => {
    if (snap.val() !== true) return;
    const next = push(ref(db, `presence/${user.uid}`));
    entry = next;
    void onDisconnect(next)
      .remove()
      .then(() => set(next, { at: serverTimestamp() }))
      .catch((err) => console.error("[chat] presence failed", err));
  });

  const channel = new BroadcastChannel(SIGN_OUT_CHANNEL);
  channel.onmessage = () => onSignedOutElsewhere();

  return {
    db,
    uid: user.uid,
    close: async () => {
      stopConnected();
      channel.close();
      if (entry) await remove(entry).catch(() => undefined);
      goOffline(db);
    },
  };
}

// One connection per tab, shared by everything that uses the chat. Released a tick late so a
// quick unmount/remount (React Strict Mode) doesn't drop and reopen it.
let current: ReturnType<typeof open> | null = null;
let holders = 0;

export function acquireChat(onSignedOutElsewhere: () => void): Promise<ChatConnection> {
  holders++;
  const opening = (current ??= open(onSignedOutElsewhere));
  // A failed attempt isn't kept: the next acquire tries again.
  opening.catch(() => {
    if (current === opening) current = null;
  });
  return opening;
}

export function releaseChat(): void {
  holders--;
  setTimeout(() => {
    if (holders > 0 || !current) return;
    const closing = current;
    current = null;
    void closing.then((c) => c.close()).catch(() => undefined);
  }, 0);
}

/** Closes this tab's connection without telling anyone (another tab already signed out). */
export async function leaveChat(): Promise<void> {
  const opening = current;
  current = null;
  const connection = opening ? await opening.catch(() => null) : null;
  await connection?.close();
}

/**
 * Sign-out: take the user offline everywhere (every tab's entry), then tell the other tabs.
 * Runs before the session cookie is cleared, while the chat token is still valid.
 */
export async function goOfflineEverywhere(): Promise<void> {
  const opening = current;
  current = null;
  const connection = opening ? await opening.catch(() => null) : null;
  if (connection) {
    await remove(ref(connection.db, `presence/${connection.uid}`)).catch(() => undefined);
    await connection.close();
  }
  const channel = new BroadcastChannel(SIGN_OUT_CHANNEL);
  channel.postMessage("signed-out");
  channel.close();
}

export async function sendMessage({ db, uid }: ChatConnection, text: string): Promise<void> {
  const body = text.trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!body) return;
  await push(ref(db, MESSAGES_PATH), { from: uid, text: body, at: serverTimestamp() });
  await markRead({ db, uid });
}

export const markRead = ({ db, uid }: ChatConnection) => set(ref(db, `reads/${uid}`), serverTimestamp());
