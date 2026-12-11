import "server-only";
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Readable } from "node:stream";
import { storageSlug } from "@/lib/format";
import { optionalEnv, requireEnv } from "./env";

/** SigV4 presigned URLs can't live longer than 7 days. */
export const MAX_PRESIGN_SECONDS = 7 * 24 * 60 * 60;

let client: S3Client | undefined;

function s3(): S3Client {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${requireEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: requireEnv("R2_ACCESS_KEY_ID"), secretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY") },
    // R2 doesn't support the SDK's default CRC checksums on presigned browser uploads.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

const bucket = () => requireEnv("R2_BUCKET");

/**
 * videos/<genre>/<name>/<episode>-<id>.mp4, e.g. videos/du-lich/lang-thang/tap-1-mubNGNOY.mp4: a folder
 * per genre, then per series, named by episode. The id suffix keeps two uploads of the same episode (a re-upload, or a
 * temporary composer upload) from overwriting each other.
 */
export const videoObjectKey = (video: { id: string; genre: string; name: string; episode: string }) =>
  `videos/${storageSlug(video.genre)}/${storageSlug(video.name)}/${storageSlug(video.episode)}-${video.id.slice(0, 8)}.mp4`;

/** Browser uploads straight to R2 with this URL (architecture §6.2). */
export function presignUpload(key: string, contentType: string): Promise<string> {
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }), { expiresIn: 60 * 60 });
}

export function presignDownload(key: string, expiresInSeconds: number): Promise<string> {
  const expiresIn = Math.min(Math.max(Math.ceil(expiresInSeconds), 60), MAX_PRESIGN_SECONDS);
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn });
}

/** Optional public custom domain (R2_PUBLIC_BASE_URL) for links that must outlive 7 days. */
export const hasPublicDomain = () => !!optionalEnv("R2_PUBLIC_BASE_URL");

export function publicObjectUrl(key: string): string | null {
  const base = optionalEnv("R2_PUBLIC_BASE_URL");
  return base ? `${base.replace(/\/+$/, "")}/${key}` : null;
}

export async function headObject(key: string): Promise<{ sizeBytes: number; contentType: string | null } | null> {
  try {
    const res = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { sizeBytes: res.ContentLength ?? 0, contentType: res.ContentType ?? null };
  } catch (err) {
    if (err instanceof S3ServiceException && err.$metadata.httpStatusCode === 404) return null;
    throw err;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/** Streams a body of unknown length into R2 as a multipart upload, without buffering the whole file. */
export async function uploadStream(key: string, body: Readable, contentType: string): Promise<void> {
  await new Upload({
    client: s3(),
    params: { Bucket: bucket(), Key: key, Body: body, ContentType: contentType },
    partSize: 16 * 1024 * 1024,
    queueSize: 4,
  }).done();
}

/** Server-side copy inside the bucket (no download). Single-request copy covers objects up to 5 GiB. */
export async function copyObject(fromKey: string, toKey: string): Promise<void> {
  await s3().send(new CopyObjectCommand({ Bucket: bucket(), Key: toKey, CopySource: `${bucket()}/${fromKey.split("/").map(encodeURIComponent).join("/")}` }));
}
