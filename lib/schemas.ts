import { z } from "zod";
import { PLATFORMS, TIKTOK_PRIVACY_LEVELS } from "./types";

/** Request bodies for the /api routes. Shared so the client can type its requests. */

/** Default per-video limit (architecture §11.5); admins change it in Settings (`config/app`). */
export const DEFAULT_MAX_UPLOAD_BYTES = 4_000_000_000;
/** Hard ceiling for the setting: a browser upload is one presigned PUT, and R2 caps single PUTs just under 5 GiB. */
export const UPLOAD_LIMIT_CEILING_BYTES = 5_000_000_000;
export const UPLOAD_LIMIT_FLOOR_BYTES = 100_000_000;
export const ALLOWED_VIDEO_TYPES = ["video/mp4"] as const;
/** Cover images for the Drive archive. */
export const COVER_ACCEPT = "image/jpeg,image/png,image/webp";
const COVER_TYPE = /^image\/(jpeg|png|webp)$/;
export const MAX_COVER_BYTES = 20_000_000;
export const isCoverType = (type: string) => COVER_TYPE.test(type);

const platform = z.enum(PLATFORMS);

/** Every video has a genre, a series name and an episode; together they decide its storage path. */
export const videoDetailsSchema = z.object({
  genre: z.string().trim().min(1, { message: "Chọn thể loại" }).max(50, { message: "Thể loại tối đa 50 ký tự" }),
  name: z.string().trim().min(1, { message: "Nhập tên phim" }).max(100, { message: "Tên phim tối đa 100 ký tự" }),
  episode: z.string().trim().min(1, { message: "Nhập tập" }).max(50, { message: "Tập tối đa 50 ký tự" }),
});
export type VideoDetails = z.infer<typeof videoDetailsSchema>;

export const uploadUrlSchema = videoDetailsSchema.extend({
  fileName: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_VIDEO_TYPES, { message: "Chỉ hỗ trợ video MP4" }),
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
  description: z.string().trim().max(5000, { message: "Mô tả tối đa 5000 ký tự" }),
  fileName: z.string().min(1).max(255),
  contentType: z.string().regex(/^video\//, { message: "Hãy chọn một file video" }),
  sizeBytes: z.number().int().positive(),
  /** Optional cover image, stored next to the video in its episode folder. */
  cover: z
    .object({
      fileName: z.string().min(1).max(255),
      contentType: z.string().regex(COVER_TYPE, { message: "Ảnh bìa phải là JPG, PNG hoặc WebP" }),
      sizeBytes: z.number().int().positive().max(MAX_COVER_BYTES, { message: "Ảnh bìa tối đa 20 MB" }),
    })
    .nullable(),
});
export type ArchiveUploadInput = z.infer<typeof archiveUploadSchema>;

/** The fields of an archive video that can be edited in the sheet and synced back. */
export const archiveEditableSchema = archiveUploadSchema.pick({ genre: true, name: true, episode: true, description: true });
export type ArchiveEditable = z.infer<typeof archiveEditableSchema>;

export const updateSettingsSchema = z.object({
  maxUploadBytes: z
    .number()
    .int()
    .min(UPLOAD_LIMIT_FLOOR_BYTES, { message: "Giới hạn tải lên tối thiểu là 0,1 GB" })
    .max(UPLOAD_LIMIT_CEILING_BYTES, { message: "Giới hạn tải lên tối đa là 5 GB" }),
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
    platforms: z.array(platform).min(1, { message: "Hãy chọn ít nhất một nền tảng" }),
    caption: z.string().trim().min(1, { message: "Hãy viết chú thích" }).max(2200),
    captions: z.partialRecord(platform, z.string().trim().min(1).max(5000)),
    youtube: z.object({ title: z.string().trim().min(1).max(100), description: z.string().max(5000), privacyStatus: z.enum(["public", "unlisted", "private"]) }).nullable(),
    tiktok: z.object({ privacyLevel: z.enum(TIKTOK_PRIVACY_LEVELS).nullable() }).nullable(),
    scheduledAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .refine((p) => !p.platforms.includes("youtube") || p.youtube, { message: "YouTube cần có tiêu đề", path: ["youtube"] });
export type CreatePostInput = z.infer<typeof createPostSchema>;
