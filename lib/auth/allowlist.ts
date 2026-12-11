import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { ALLOWLIST_DOC } from "./config";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export type Access = "none" | "member" | "super_admin";

const emailSet = (value: unknown) => new Set(Array.isArray(value) ? value.filter((e): e is string => typeof e === "string").map(normalizeEmail) : []);

/** Both lists from config/access, read on every check (no cache), so changes apply on the next request. */
async function accessLists() {
  const snap = await adminDb().collection(ALLOWLIST_DOC.collection).doc(ALLOWLIST_DOC.id).get();
  return { members: emailSet(snap.get(ALLOWLIST_DOC.field)), superAdmins: emailSet(snap.get(ALLOWLIST_DOC.superAdminField)) };
}

/** Super admins don't need to be in the member list too. */
export async function accessFor(email: string | undefined): Promise<Access> {
  if (!email) return "none";
  const { members, superAdmins } = await accessLists();
  const target = normalizeEmail(email);
  return superAdmins.has(target) ? "super_admin" : members.has(target) ? "member" : "none";
}

export const isEmailAllowed = async (email: string | undefined) => (await accessFor(email)) !== "none";

/** Everyone who may sign in, normalized. */
export async function allowedEmails(): Promise<Set<string>> {
  const { members, superAdmins } = await accessLists();
  return new Set([...members, ...superAdmins]);
}
