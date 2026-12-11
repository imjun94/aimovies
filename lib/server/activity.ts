import "server-only";
import { randomUUID } from "node:crypto";
import { ServerValue } from "firebase-admin/database";
import { LATEST_ACTION_PATH, type ActionType } from "@/lib/activity";
import { adminRtdb } from "@/lib/firebase/admin";

export interface Actor {
  uid: string;
  displayName: string;
}

/**
 * Publishes the latest team action. Written by the server only (the rules deny client writes), so
 * the name always matches who did it. Never fails the action itself.
 */
export async function recordAction(actor: Actor, type: ActionType, text: string, href: string | null = null): Promise<void> {
  const db = adminRtdb();
  if (!db) return;
  try {
    await db.ref(LATEST_ACTION_PATH).set({ id: randomUUID(), type, actorUid: actor.uid, actorName: actor.displayName, text, href, at: ServerValue.TIMESTAMP });
  } catch (err) {
    console.error("[activity] couldn't record the latest action", err);
  }
}
