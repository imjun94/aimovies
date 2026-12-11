import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { optionalEnv, requireEnv } from "./env";

/**
 * AES-256-GCM for secrets stored in Firestore (OAuth refresh tokens). Firestore is already
 * closed to clients; this keeps the tokens useless if the database is ever exported or leaked.
 * Key: TOKEN_ENCRYPTION_KEY, 32 random bytes in base64 (`openssl rand -base64 32`).
 */

const VERSION = "v1";

function key(): Buffer {
  const k = Buffer.from(requireEnv("TOKEN_ENCRYPTION_KEY"), "base64");
  if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes in base64 (openssl rand -base64 32).");
  return k;
}

export const hasEncryptionKey = () => !!optionalEnv("TOKEN_ENCRYPTION_KEY");

export function seal(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}

export function open(sealed: string): string {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || !data) throw new Error("Unrecognised sealed value.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}
