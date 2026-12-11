import { z } from "zod";
import { PLATFORMS, TIKTOK_PRIVACY_LEVELS } from "./types";

/** Request bodies for the /api routes. Shared so the client can type its requests. */

export const MAX_UPLOAD_BYTES = 4_000_000_000; // architecture §11.5
export const ALLOWED_VIDEO_TYPES = ["video/mp4"] as const;

const platform = z.enum(PLATFORMS);

export const uploadUrlSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_VIDEO_TYPES, { message: "Only MP4 videos are supported" }),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES, { message: "Video is larger than 4 GB" }),
  durationSec: z.number().positive().nullable(),
  /** true from the Library page; false from the composer (decided when posting). */
  saveToLibrary: z.boolean(),
});
export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;

export const importDriveSchema = z.object({
  fileId: z.string().min(1).max(200),
  accessToken: z.string().min(1),
  saveToLibrary: z.boolean(),
});
export type ImportDriveInput = z.infer<typeof importDriveSchema>;

export const updateVideoSchema = z.object({
  title: z.string().trim().min(1).max(200),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20),
});

export const createPostSchema = z
  .object({
    videoId: z.string().min(1),
    /** Keep the video in the Library after posting. Ignored for videos already in the Library. */
    saveToLibrary: z.boolean(),
    platforms: z.array(platform).min(1, { message: "Choose at least one platform" }),
    caption: z.string().trim().min(1, { message: "Write a caption" }).max(2200),
    captions: z.partialRecord(platform, z.string().trim().min(1).max(5000)),
    youtube: z.object({ title: z.string().trim().min(1).max(100), description: z.string().max(5000), privacyStatus: z.enum(["public", "unlisted", "private"]) }).nullable(),
    tiktok: z.object({ privacyLevel: z.enum(TIKTOK_PRIVACY_LEVELS).nullable() }).nullable(),
    scheduledAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .refine((p) => !p.platforms.includes("youtube") || p.youtube, { message: "YouTube needs a title", path: ["youtube"] });
export type CreatePostInput = z.infer<typeof createPostSchema>;
