"use client";

import RefreshIcon from "@mui/icons-material/Refresh";
import { onValue, ref } from "firebase/database";
import { useEffect, useState } from "react";
import { acquireChat, isChatConfigured, releaseChat } from "@/lib/chat/client";
import { APP_VERSION, APP_VERSION_PATH, formatVersion, isNewerVersion } from "@/lib/version";

/** The newest production version, live from the realtime database (written when a new build starts). */
function useLatestVersion(): string | null {
  const [latest, setLatest] = useState<string | null>(null);
  useEffect(() => {
    if (!isChatConfigured) return;
    let unsubscribe: (() => void) | undefined;
    let active = true;
    acquireChat(() => setLatest(null))
      .then(({ db }) => {
        if (!active) return;
        unsubscribe = onValue(
          ref(db, APP_VERSION_PATH),
          (snap) => setLatest(typeof snap.val() === "string" ? snap.val() : null),
          (err) => console.error("[app-version]", err),
        );
      })
      .catch(() => undefined); // the chat bubble shows connection problems
    return () => {
      active = false;
      unsubscribe?.();
      releaseChat();
    };
  }, []);
  return latest;
}

/** This tab's version, plus a reload prompt as soon as a newer build goes live. */
export function AppVersion() {
  const latest = useLatestVersion();
  return (
    <div className="space-y-2">
      <div className="text-[11px] text-slate-500">Phiên bản {formatVersion(APP_VERSION)}</div>
      {latest && isNewerVersion(latest) && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="flex w-full items-center gap-2 rounded-lg bg-amber-400/15 px-2.5 py-2 text-left text-amber-200 transition-colors hover:bg-amber-400/25"
        >
          <RefreshIcon sx={{ fontSize: 16 }} />
          <span>
            <span className="block font-semibold">Có phiên bản mới {formatVersion(latest)}</span>
            <span className="block text-[11px] text-amber-200/80">Bấm để tải lại trang</span>
          </span>
        </button>
      )}
    </div>
  );
}
