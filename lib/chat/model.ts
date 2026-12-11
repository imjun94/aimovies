/**
 * Team chat in Firebase Realtime Database (rules: database.rules.json). One conversation for
 * the whole team:
 *
 *   chat/messages/{id}           { from, text, at }  the team's single thread (push ids = time order)
 *   presence/{uid}/{connection}  { at }  one entry per open tab; removed by onDisconnect
 *   reads/{uid}                  time {uid} last read the thread (for the unread badge)
 */

export interface ChatUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
}

export interface ChatMessage {
  id: string;
  from: string;
  text: string;
  /** ms since epoch (server time). */
  at: number;
}

export const MESSAGES_PATH = "chat/messages";
export const MAX_MESSAGE_LENGTH = 4000;
/** How many recent messages the chat loads (and counts unread in). */
export const HISTORY_LIMIT = 200;
