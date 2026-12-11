/**
 * "Who just did what": the server overwrites one node in the Realtime Database after each team
 * action, and every open tab shows it as a toast (except the person who did it).
 *
 *   latest-action   { id, type, actorUid, actorName, text, href, at }
 */
export const LATEST_ACTION_PATH = "latest-action";

export type ActionType = "archive_upload" | "archive_sync" | "library_upload" | "post_created" | "settings_changed";

export interface LatestAction {
  /** New for every action, so two identical actions still show twice. */
  id: string;
  type: ActionType;
  actorUid: string;
  actorName: string;
  /** What happened, after the name: "vừa đăng “Lang Thang | Tập 1” lên TikTok, YouTube". */
  text: string;
  /** Where to look at it. */
  href: string | null;
  /** ms since epoch (server time). */
  at: number;
}
