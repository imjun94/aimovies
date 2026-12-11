"use client";

import useSWR, { type SWRConfiguration } from "swr";
import type { ChatUser } from "@/lib/chat/model";
import { OPEN_POST_STATUSES } from "@/lib/status";
import type { AppConfig, AppSettings, ArchiveVideo, DriveArchive, Integrations, Post, PostDetail, Video } from "@/lib/types";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 401) {
    // Session expired or revoked: a full page load lets the server-side session gate redirect to sign-in.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- not in a component, no router here
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
  if (!res.ok) throw new ApiClientError(res.status, data.error ?? `Yêu cầu thất bại (${res.status})`);
  return data as T;
}

const fetcher = <T,>(url: string) => apiFetch<T>(url);

export const useConfig = () => useSWR<AppConfig>("/api/config", fetcher, { revalidateOnFocus: false });

export const useSettings = () => useSWR<AppSettings>("/api/settings", fetcher);

/** The signed-in user's linked services (Google Drive). */
export const useIntegrations = () => useSWR<Integrations>("/api/integrations", fetcher, { revalidateOnFocus: true });

/** Full-page navigation into the Drive link flow; Google sends the user back to `next`. */
export const driveConnectUrl = (next: string) => `/api/integrations/google-drive/connect?next=${encodeURIComponent(next)}`;

/** Same flow, linking the team's archive Drive account instead of the user's own. */
export const archiveConnectUrl = (next: string) => `/api/integrations/google-drive/connect?target=archive&next=${encodeURIComponent(next)}`;

export const useDriveArchive = () => useSWR<DriveArchive>("/api/archive", fetcher);

/** People in the team chat (allow-listed users who have signed in). */
export const useChatUsers = () => useSWR<ChatUser[]>("/api/chat/users", fetcher, { revalidateOnFocus: false });

export const useArchiveVideos = () => useSWR<ArchiveVideo[]>("/api/archive/videos", fetcher);

export const useLibraryVideos = (opts?: SWRConfiguration) => useSWR<Video[]>("/api/videos", fetcher, opts);

export const useVideo = (id: string) => useSWR<Video>(`/api/videos/${id}`, fetcher);

export const usePosts = (videoId?: string) => useSWR<Post[]>(videoId ? `/api/posts?videoId=${encodeURIComponent(videoId)}` : "/api/posts", fetcher);

export const usePostDetail = (id: string) => useSWR<PostDetail>(`/api/posts/${id}`, fetcher);

export const hasOpenPosts = (posts: Post[] | undefined) => !!posts?.some((p) => OPEN_POST_STATUSES.includes(p.status));
