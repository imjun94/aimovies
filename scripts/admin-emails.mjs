#!/usr/bin/env node
/**
 * Manage the sign-in allowlist: Firestore config/access → "admin-emails" (string array).
 *
 *   npm run admin-emails -- list
 *   npm run admin-emails -- add someone@example.com [more@example.com ...]
 *   npm run admin-emails -- remove someone@example.com
 *
 * Reads Firebase Admin credentials from .env.local (same variables as the app).
 */
import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

// Keep in sync with ALLOWLIST_DOC in lib/auth/config.ts.
const COLLECTION = "config";
const DOC_ID = "access";
const FIELD = "admin-emails";

const [command, ...args] = process.argv.slice(2);
const emails = args.map((e) => e.trim().toLowerCase()).filter(Boolean);

function usage(message) {
  if (message) console.error(`Error: ${message}\n`);
  console.error("Usage: npm run admin-emails -- <list | add <email...> | remove <email...>>");
  process.exit(1);
}

if (!["list", "add", "remove"].includes(command)) usage();
if (command !== "list" && emails.length === 0) usage("give at least one email");
const invalid = emails.filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
if (invalid.length) usage(`not an email: ${invalid.join(", ")}`);

for (const name of ["FIREBASE_ADMIN_PROJECT_ID", "FIREBASE_ADMIN_CLIENT_EMAIL", "FIREBASE_ADMIN_PRIVATE_KEY"]) {
  if (!process.env[name]) usage(`${name} is not set. Fill in .env.local (see .env.example).`);
}

const app = initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, "\n"),
  }),
});
const ref = getFirestore(app).collection(COLLECTION).doc(DOC_ID);

if (command === "add") {
  await ref.set({ [FIELD]: FieldValue.arrayUnion(...emails) }, { merge: true });
} else if (command === "remove") {
  await ref.set({ [FIELD]: FieldValue.arrayRemove(...emails) }, { merge: true });
}

const current = (await ref.get()).get(FIELD) ?? [];
console.log(`${COLLECTION}/${DOC_ID}.${FIELD} (${current.length}):`);
for (const e of current) console.log(`  - ${e}`);
