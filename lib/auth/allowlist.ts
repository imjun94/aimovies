import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { ALLOWLIST_DOC } from "./config";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/**
 * True when the email is in config/access["admin-emails"].
 * Read on every check (no cache), so removing an email revokes access on the next request.
 */
export async function isEmailAllowed(email: string | undefined): Promise<boolean> {
  if (!email) return false;
  const snap = await adminDb().collection(ALLOWLIST_DOC.collection).doc(ALLOWLIST_DOC.id).get();
  const emails: unknown = snap.get(ALLOWLIST_DOC.field);
  if (!Array.isArray(emails)) return false;
  const target = normalizeEmail(email);
  return emails.some((e) => typeof e === "string" && normalizeEmail(e) === target);
}
