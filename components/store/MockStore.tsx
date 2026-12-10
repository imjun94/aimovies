"use client";

/**
 * In-memory stand-in for Firestore + the /api/* route handlers.
 * Each action mirrors one route in architecture §7 and simulates its async
 * behaviour (upload progress, Drive import, Upload-Post status sync) with timers.
 * Swap these actions for real fetch() calls when the backend exists.
 *
 * The signed-in user is real (from the verified session); everything else is mock data.
 */

import Alert, { type AlertColor } from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { newId } from "@/lib/format";
import { useSessionUser } from "@/components/auth/SessionProvider";
import { mockMembers, mockPosts, mockSettings, mockVideos, TIMEZONE } from "@/lib/mock-data";
import { deriveOverallStatus } from "@/lib/status";
import type { AppSettings, DriveFile, Member, Platform, Post, PostTarget, Role, Video } from "@/lib/types";

export interface NewPostInput {
  videoId: string;
  platforms: Platform[];
  caption: string;
  captions: Post["captions"];
  youtube: Post["youtube"];
  tiktok: Post["tiktok"];
  scheduledAt: string | null;
}

interface Toast {
  id: number;
  message: string;
  severity: AlertColor;
}

interface Store {
  me: Member;
  members: Member[];
  videos: Video[];
  posts: Post[];
  settings: AppSettings;
  can: { post: boolean; upload: boolean; admin: boolean };
  setMyRole: (role: Role) => void;
  uploadFiles: (files: { name: string; sizeBytes: number; durationSec?: number | null }[]) => void;
  importDriveFiles: (files: DriveFile[]) => void;
  updateVideo: (id: string, patch: Pick<Video, "title" | "tags">) => void;
  deleteVideo: (id: string) => boolean;
  createPost: (input: NewPostInput) => string;
  retryPost: (id: string) => void;
  syncPost: (id: string) => void;
  notify: (message: string, severity?: AlertColor) => void;
}

const StoreContext = createContext<Store | null>(null);

const nowIso = () => new Date().toISOString();
const titleFromFileName = (name: string) =>
  name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function MockStoreProvider({ children }: { children: ReactNode }) {
  const user = useSessionUser();
  const [previewRole, setPreviewRole] = useState<Role>("admin");
  const [videos, setVideos] = useState(mockVideos);
  const [posts, setPosts] = useState(mockPosts);
  const settings = mockSettings; // read-only until a settings screen exists
  const [toast, setToast] = useState<Toast | null>(null);
  const toastSeq = useRef(0);

  // Everyone on the allowlist is an admin; the role can be switched locally to preview the UI.
  const me = useMemo<Member>(
    () => ({ uid: user.uid, email: user.email, displayName: user.displayName, photoURL: user.photoURL, role: previewRole, active: true, createdAt: "" }),
    [user, previewRole],
  );
  const members = useMemo(() => [me, ...mockMembers.filter((m) => m.email !== me.email)], [me]);

  const notify = useCallback((message: string, severity: AlertColor = "success") => {
    setToast({ id: ++toastSeq.current, message, severity });
  }, []);

  const patchVideo = useCallback((id: string, patch: Partial<Video>) => {
    setVideos((vs) => vs.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: nowIso() } : v)));
  }, []);

  /** Simulates the browser PUT to R2 (or the Drive → R2 stream) reporting progress. */
  const simulateTransfer = useCallback(
    (id: string, onDone: () => void) => {
      let progress = 0;
      const timer = setInterval(() => {
        progress = Math.min(100, progress + 8 + Math.random() * 18);
        patchVideo(id, { progress: Math.round(progress) });
        if (progress >= 100) {
          clearInterval(timer);
          onDone();
        }
      }, 400);
    },
    [patchVideo],
  );

  const uploadFiles: Store["uploadFiles"] = useCallback(
    (files) => {
      const created: Video[] = files.map((f) => {
        const id = newId("v");
        return {
          id,
          title: titleFromFileName(f.name),
          tags: [],
          source: "upload",
          driveFileId: null,
          r2Key: `videos/${id}/original.mp4`,
          contentType: "video/mp4",
          sizeBytes: f.sizeBytes,
          durationSec: f.durationSec ?? null,
          status: "uploading",
          progress: 0,
          error: null,
          postCount: 0,
          lastPostedAt: null,
          createdBy: me.uid,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
      });
      setVideos((vs) => [...created, ...vs]);
      created.forEach((v) =>
        simulateTransfer(v.id, () => {
          patchVideo(v.id, { status: "ready", progress: undefined });
          notify(`“${v.title}” is ready`);
        }),
      );
    },
    [me.uid, notify, patchVideo, simulateTransfer],
  );

  const importDriveFiles: Store["importDriveFiles"] = useCallback(
    (files) => {
      // One request per file (architecture §6.3), so each file succeeds or fails on its own.
      files.forEach((f) => {
        const id = newId("v");
        const video: Video = {
          id,
          title: titleFromFileName(f.name),
          tags: [],
          source: "drive",
          driveFileId: f.id,
          r2Key: `videos/${id}/original.mp4`,
          contentType: "video/mp4",
          sizeBytes: f.sizeBytes,
          durationSec: null,
          status: "importing",
          progress: 0,
          error: null,
          postCount: 0,
          lastPostedAt: null,
          createdBy: me.uid,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        setVideos((vs) => [video, ...vs]);
        simulateTransfer(id, () => {
          if (f.mimeType !== "video/mp4") {
            patchVideo(id, { status: "failed", progress: undefined, error: "Only MP4 (H.264 + AAC) is supported. Convert the file and import it again." });
            notify(`Import failed: ${f.name}`, "error");
          } else {
            patchVideo(id, { status: "ready", progress: undefined, durationSec: 30 + Math.round(Math.random() * 90) });
            notify(`Imported “${video.title}” from Drive`);
          }
        });
      });
    },
    [me.uid, notify, patchVideo, simulateTransfer],
  );

  const updateVideo: Store["updateVideo"] = useCallback(
    (id, patch) => {
      patchVideo(id, patch);
      notify("Video updated");
    },
    [notify, patchVideo],
  );

  const deleteVideo: Store["deleteVideo"] = useCallback(
    (id) => {
      if (posts.some((p) => p.videoId === id && p.status === "scheduled")) {
        notify("Can't delete: this video has scheduled posts", "error");
        return false;
      }
      setVideos((vs) => vs.filter((v) => v.id !== id));
      notify("Video deleted", "info");
      return true;
    },
    [notify, posts],
  );

  const patchPost = useCallback((id: string, fn: (p: Post) => Post) => {
    setPosts((ps) =>
      ps.map((p) => {
        if (p.id !== id) return p;
        const next = fn(p);
        return { ...next, status: next.status === "submitting" ? next.status : deriveOverallStatus(next), updatedAt: nowIso() };
      }),
    );
  }, []);

  const setTargets = useCallback(
    (id: string, platforms: Platform[], patch: (p: Platform) => Partial<PostTarget>) => {
      patchPost(id, (post) => {
        const targets = { ...post.targets };
        for (const p of platforms) targets[p] = { ...targets[p]!, ...patch(p), updatedAt: nowIso() };
        return { ...post, targets, uploadPost: { ...post.uploadPost, lastCheckedAt: nowIso() } };
      });
    },
    [patchPost],
  );

  /** Simulates Upload-Post processing + our status sync (§10) for immediate posts. */
  const simulatePublish = useCallback(
    (id: string, platforms: Platform[]) => {
      setTimeout(() => setTargets(id, platforms, () => ({ status: "processing" })), 1500);
      platforms.forEach((p, i) => {
        setTimeout(
          () =>
            setTargets(id, [p], () => ({
              status: "published",
              postUrl: `https://${p}.com/gu.team/${id.slice(-6).toLowerCase()}`,
              error: null,
            })),
          3500 + i * 1500,
        );
      });
    },
    [setTargets],
  );

  const createPost: Store["createPost"] = useCallback(
    (input) => {
      const id = newId("p");
      const video = videos.find((v) => v.id === input.videoId)!;
      const ts = nowIso();
      const targets: Post["targets"] = {};
      for (const p of input.platforms) targets[p] = { status: "pending", postUrl: null, error: null, updatedAt: ts };
      const post: Post = {
        id,
        ...input,
        videoR2Key: video.r2Key,
        timezone: settings.defaultTimezone ?? TIMEZONE,
        status: "submitting",
        uploadPost: { requestId: null, jobId: null, submittedAt: null, lastCheckedAt: null },
        targets,
        createdBy: me.uid,
        createdAt: ts,
        updatedAt: ts,
      };
      setPosts((ps) => [post, ...ps]);
      setVideos((vs) => vs.map((v) => (v.id === video.id ? { ...v, postCount: v.postCount + 1, lastPostedAt: ts } : v)));

      // Upload-Post accepts the request (POST /api/upload) after a short delay.
      setTimeout(() => {
        setPosts((ps) =>
          ps.map((p) =>
            p.id === id
              ? {
                  ...p,
                  status: input.scheduledAt ? "scheduled" : "submitted",
                  uploadPost: {
                    requestId: input.scheduledAt ? null : `req_${id.slice(-4).toLowerCase()}`,
                    jobId: input.scheduledAt ? `job_${id.slice(-4).toLowerCase()}` : null,
                    submittedAt: nowIso(),
                    lastCheckedAt: nowIso(),
                  },
                  updatedAt: nowIso(),
                }
              : p,
          ),
        );
        if (!input.scheduledAt) simulatePublish(id, input.platforms);
      }, 900);
      return id;
    },
    [me.uid, settings.defaultTimezone, simulatePublish, videos],
  );

  const retryPost: Store["retryPost"] = useCallback(
    (id) => {
      const post = posts.find((p) => p.id === id);
      if (!post) return;
      const failed = (Object.keys(post.targets) as Platform[]).filter((p) => post.targets[p]!.status === "failed");
      if (failed.length === 0) return;
      setTargets(id, failed, () => ({ status: "pending", error: null }));
      simulatePublish(id, failed);
      notify(`Retrying ${failed.length} platform${failed.length > 1 ? "s" : ""}`, "info");
    },
    [notify, posts, setTargets, simulatePublish],
  );

  const syncPost: Store["syncPost"] = useCallback(
    (id) => {
      patchPost(id, (p) => ({ ...p, uploadPost: { ...p.uploadPost, lastCheckedAt: nowIso() } }));
      notify("Status synced with Upload-Post", "info");
    },
    [notify, patchPost],
  );

  const setMyRole = useCallback(
    (role: Role) => {
      setPreviewRole(role);
      notify(`Previewing the app as ${role}`, "info");
    },
    [notify],
  );

  const value = useMemo<Store>(
    () => ({
      me,
      members,
      videos,
      posts,
      settings,
      can: { post: me.role !== "viewer", upload: me.role !== "viewer", admin: me.role === "admin" },
      setMyRole,
      uploadFiles,
      importDriveFiles,
      updateVideo,
      deleteVideo,
      createPost,
      retryPost,
      syncPost,
      notify,
    }),
    [me, members, videos, posts, settings, setMyRole, uploadFiles, importDriveFiles, updateVideo, deleteVideo, createPost, retryPost, syncPost, notify],
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
      <Snackbar
        key={toast?.id}
        open={!!toast}
        autoHideDuration={3500}
        onClose={(_, reason) => reason !== "clickaway" && setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert severity={toast?.severity ?? "success"} variant="filled" onClose={() => setToast(null)} sx={{ width: "100%" }}>
          {toast?.message}
        </Alert>
      </Snackbar>
    </StoreContext.Provider>
  );
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <MockStoreProvider>");
  return ctx;
}

export function useMemberName() {
  const { members } = useStore();
  return (uid: string) => members.find((m) => m.uid === uid)?.displayName ?? uid;
}
