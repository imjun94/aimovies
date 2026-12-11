"use client";

import { onValue, ref } from "firebase/database";
import { useEffect, useState } from "react";
import { useNotify } from "@/components/providers/ToastProvider";
import { LATEST_ACTION_PATH, type LatestAction } from "@/lib/activity";
import { acquireChat, isChatConfigured, releaseChat, type ChatConnection } from "@/lib/chat/client";

/**
 * Shows a toast when someone else in the team uploads, posts or changes the shared settings.
 * Listens to the server-written latest-action node on the chat's database connection.
 */
export function ActivityToasts() {
  const notify = useNotify();
  const [connection, setConnection] = useState<ChatConnection | null>(null);

  useEffect(() => {
    if (!isChatConfigured) return;
    let active = true;
    acquireChat(() => setConnection(null))
      .then((c) => active && setConnection(c))
      .catch(() => undefined); // the chat bubble shows connection problems
    return () => {
      active = false;
      releaseChat();
    };
  }, []);

  useEffect(() => {
    if (!connection) return;
    // The first value is whatever happened before this tab opened: not news.
    let seen: string | null | undefined;
    return onValue(
      ref(connection.db, LATEST_ACTION_PATH),
      (snap) => {
        const action = snap.val() as LatestAction | null;
        const first = seen === undefined;
        if (action?.id === seen) return;
        seen = action?.id ?? null;
        if (first || !action || action.actorUid === connection.uid) return;
        notify(`${action.actorName} ${action.text}`, "info");
      },
      (err) => console.error("[activity]", err),
    );
  }, [connection, notify]);

  return null;
}
