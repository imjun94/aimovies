import { z } from "zod";
import { PLATFORMS, TIKTOK_PRIVACY_LEVELS } from "./types";

/** Request bodies for the /api routes. Shared so the client can type its requests. */

/** Default per-video limit (architecture §11.5); admins change it in Settings (`config/app`). */
export const DEFAULT_MAX_UPLOAD_BYTES = 4_000_000_000;
/** Hard ceiling for the setting: a browser upload is one presigned PUT, and R2 caps single PUTs just under 5 GiB. */
export const UPLOAD_LIMIT_CEILING_BYTES = 5_000_000_000;
export const UPLOAD_LIMIT_FLOOR_BYTES = 100_000_000;
export const ALLOWED_VIDEO_TYPES = ["video/mp4"] as const;

const platform = z.enum(PLATFORMS);

/** Every video belongs to a named series and has an episode; both decide its storage path. */
export const videoDetailsSchema = z.object({
  name: z.string().trim().min(1, { message: "Enter the video name" }).max(100, { message: "Name is at most 100 characters" }),
  episode: z.string().trim().min(1, { message: "Enter the episode" }).max(50, { message: "Episode is at most 50 characters" }),
});
export type VideoDetails = z.infer<typeof videoDetailsSchema>;

export const uploadUrlSchema = videoDetailsSchema.extend({
  fileName: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_VIDEO_TYPES, { message: "Only MP4 videos are supported" }),
  /** Checked against the current limit from Settings on the server. */
  sizeBytes: z.number().int().positive(),
  durationSec: z.number().positive().nullable(),
  /** true from the Library page; false from the composer (decided when posting). */
  saveToLibrary: z.boolean(),
});
export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;

export const importDriveSchema = videoDetailsSchema.extend({
  fileId: z.string().min(1).max(200),
  saveToLibrary: z.boolean(),
});
export type ImportDriveInput = z.infer<typeof importDriveSchema>;

/** Drive archive upload: the file goes straight from the browser to Google Drive, so no R2 size limit. */
export const archiveUploadSchema = videoDetailsSchema.extend({
  description: z.string().trim().max(5000, { message: "Description is at most 5000 characters" }),
  fileName: z.string().min(1).max(255),
  contentType: z.string().regex(/^video\//, { message: "Choose a video file" }),
  sizeBytes: z.number().int().positive(),
});
export type ArchiveUploadInput = z.infer<typeof archiveUploadSchema>;

export const updateSettingsSchema = z.object({
  maxUploadBytes: z
    .number()
    .int()
    .min(UPLOAD_LIMIT_FLOOR_BYTES, { message: "The upload limit must be at least 0.1 GB" })
    .max(UPLOAD_LIMIT_CEILING_BYTES, { message: "The upload limit can be at most 5 GB" }),
});
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

export const updateVideoSchema = videoDetailsSchema.extend({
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
