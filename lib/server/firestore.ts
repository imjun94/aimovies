import "server-only";
import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";

export const videosCol = () => adminDb().collection("videos");
export const postsCol = () => adminDb().collection("posts");
export const archiveVideosCol = () => adminDb().collection("archiveVideos");

/** Firestore Timestamp → ISO string, recursively, so docs can be returned as the shared DTO types. */
function toPlain(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(toPlain);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v)]));
  return value;
}

export function fromSnapshot<T extends { id: string }>(snap: DocumentSnapshot): T {
  return { ...(toPlain(snap.data()) as object), id: snap.id } as T;
}

export const nowIso = () => new Date().toISOString();
