import type { AppSettings, DriveFile, Member, Post, Video } from "./types";

export const TIMEZONE = "Asia/Ho_Chi_Minh";

export const mockMembers: Member[] = [
  { uid: "uid_lan", email: "lan.nguyen@gu-team.vn", displayName: "Nguyễn Lan", role: "admin", active: true, createdAt: "2026-10-01T02:00:00Z" },
  { uid: "uid_minh", email: "minh.tran@gu-team.vn", displayName: "Trần Minh", role: "editor", active: true, createdAt: "2026-10-03T03:15:00Z" },
  { uid: "uid_huong", email: "huong.le@gu-team.vn", displayName: "Lê Hương", role: "editor", active: true, createdAt: "2026-10-12T08:40:00Z" },
  { uid: "uid_tuan", email: "tuan.pham@gu-team.vn", displayName: "Phạm Tuấn", role: "viewer", active: true, createdAt: "2026-11-02T01:20:00Z" },
  { uid: "uid_khoa", email: "khoa.vo@gu-team.vn", displayName: "Võ Khoa", role: "editor", active: false, createdAt: "2026-09-20T05:00:00Z" },
];

const v = (
  id: string,
  title: string,
  tags: string[],
  extra: Partial<Video> = {},
): Video => ({
  id,
  title,
  tags,
  source: "upload",
  driveFileId: null,
  r2Key: `videos/${id}/original.mp4`,
  contentType: "video/mp4",
  sizeBytes: 48_000_000,
  durationSec: 42,
  status: "ready",
  error: null,
  postCount: 0,
  lastPostedAt: null,
  createdBy: "uid_lan",
  createdAt: "2026-12-01T03:00:00Z",
  updatedAt: "2026-12-01T03:00:00Z",
  ...extra,
});

export const mockVideos: Video[] = [
  v("v_01JF7Z9PHO", "Phở bò 30 phút tại nhà", ["nấu ăn", "phở", "recipe"], {
    sizeBytes: 182_400_000, durationSec: 58, postCount: 2, lastPostedAt: "2026-12-09T12:30:00Z",
    createdAt: "2026-12-08T02:10:00Z", updatedAt: "2026-12-09T12:30:00Z",
  }),
  v("v_01JF7ZBANH", "Bánh mì Sài Gòn – 5 loại nhân", ["street food", "bánh mì"], {
    source: "drive", driveFileId: "1aBcD_banhmi", sizeBytes: 96_100_000, durationSec: 34, postCount: 1,
    lastPostedAt: "2026-12-07T11:00:00Z", createdBy: "uid_minh", createdAt: "2026-12-06T09:00:00Z",
  }),
  v("v_01JF7ZCAPH", "Cà phê muối Huế – behind the scenes", ["cà phê", "bts"], {
    sizeBytes: 64_900_000, durationSec: 27, postCount: 1, lastPostedAt: "2026-12-05T01:00:00Z",
    createdBy: "uid_huong", createdAt: "2026-12-04T04:30:00Z",
  }),
  v("v_01JF7ZDLAT", "Đà Lạt 48h – travel vlog", ["travel", "đà lạt", "vlog"], {
    source: "drive", driveFileId: "1xYz_dalat", sizeBytes: 1_240_000_000, durationSec: 312, postCount: 1,
    lastPostedAt: "2026-12-03T10:00:00Z", createdAt: "2026-12-02T06:00:00Z",
  }),
  v("v_01JF7ZEBUN", "Bún chả Hà Nội – review 3 quán", ["review", "bún chả"], {
    sizeBytes: 132_000_000, durationSec: 76, createdBy: "uid_minh", createdAt: "2026-12-09T07:45:00Z",
  }),
  v("v_01JF7ZFTRA", "Trà sữa homemade – 3 công thức", ["đồ uống", "recipe"], {
    sizeBytes: 88_500_000, durationSec: 49, postCount: 1, lastPostedAt: "2026-12-10T05:00:00Z",
    createdBy: "uid_huong", createdAt: "2026-12-09T10:20:00Z",
  }),
  v("v_01JF7ZGHOI", "Hội An về đêm", ["travel", "hội an"], {
    source: "drive", driveFileId: "1hoian_night", status: "failed",
    error: "Drive access token expired before the import finished. Pick the file again to re-import.",
    sizeBytes: 0, durationSec: null, createdAt: "2026-12-10T01:05:00Z",
  }),
  v("v_01JF7ZHGOI", "Gỏi cuốn tôm thịt – shorts", ["nấu ăn", "shorts"], {
    status: "uploading", progress: 64, sizeBytes: 54_000_000, durationSec: 22,
    createdBy: "uid_minh", createdAt: "2026-12-10T06:55:00Z",
  }),
];

export const mockPosts: Post[] = [
  {
    id: "p_01JF8KPHO1",
    videoId: "v_01JF7Z9PHO",
    videoR2Key: "videos/v_01JF7Z9PHO/original.mp4",
    platforms: ["tiktok", "instagram", "youtube"],
    caption: "Phở bò 30 phút tại nhà 🍜",
    captions: { tiktok: "Phở bò 30 phút 🍜 #phobo #nauan", instagram: "Phở bò chuẩn vị chỉ 30 phút 🍜✨ #pho #vietnamesefood" },
    youtube: { title: "Cách nấu phở bò nhanh (30 phút)", description: "Công thức rút gọn cho bữa tối.", privacyStatus: "public" },
    tiktok: { privacyLevel: "PUBLIC_TO_EVERYONE" },
    scheduledAt: "2026-12-15T12:30:00Z",
    timezone: TIMEZONE,
    status: "scheduled",
    uploadPost: { requestId: null, jobId: "job_abc123", submittedAt: "2026-12-10T06:40:00Z", lastCheckedAt: "2026-12-10T06:45:00Z" },
    targets: {
      tiktok: { status: "pending", postUrl: null, error: null, updatedAt: "2026-12-10T06:40:00Z" },
      instagram: { status: "pending", postUrl: null, error: null, updatedAt: "2026-12-10T06:40:00Z" },
      youtube: { status: "pending", postUrl: null, error: null, updatedAt: "2026-12-10T06:40:00Z" },
    },
    createdBy: "uid_lan",
    createdAt: "2026-12-10T06:40:00Z",
    updatedAt: "2026-12-10T06:40:00Z",
  },
  {
    id: "p_01JF8KPHO0",
    videoId: "v_01JF7Z9PHO",
    videoR2Key: "videos/v_01JF7Z9PHO/original.mp4",
    platforms: ["facebook", "youtube"],
    caption: "Phở bò tại nhà – bản đầy đủ",
    captions: {},
    youtube: { title: "Phở bò tại nhà (full)", description: "Bản đầy đủ.", privacyStatus: "public" },
    tiktok: null,
    scheduledAt: null,
    timezone: TIMEZONE,
    status: "published",
    uploadPost: { requestId: "req_9f2a", jobId: null, submittedAt: "2026-12-09T12:30:00Z", lastCheckedAt: "2026-12-09T12:42:00Z" },
    targets: {
      facebook: { status: "published", postUrl: "https://facebook.com/gu.team/videos/1000001", error: null, updatedAt: "2026-12-09T12:36:00Z" },
      youtube: { status: "published", postUrl: "https://youtube.com/shorts/aBcD1234", error: null, updatedAt: "2026-12-09T12:41:00Z" },
    },
    createdBy: "uid_lan",
    createdAt: "2026-12-09T12:30:00Z",
    updatedAt: "2026-12-09T12:41:00Z",
  },
  {
    id: "p_01JF8KBANH",
    videoId: "v_01JF7ZBANH",
    videoR2Key: "videos/v_01JF7ZBANH/original.mp4",
    platforms: ["tiktok", "instagram", "facebook"],
    caption: "5 loại bánh mì phải thử ở Sài Gòn 🥖",
    captions: { tiktok: "Bánh mì nào ngon nhất? 🥖 #banhmi #saigon" },
    youtube: null,
    tiktok: { privacyLevel: "PUBLIC_TO_EVERYONE" },
    scheduledAt: null,
    timezone: TIMEZONE,
    status: "partially_published",
    uploadPost: { requestId: "req_71bc", jobId: null, submittedAt: "2026-12-07T11:00:00Z", lastCheckedAt: "2026-12-07T11:20:00Z" },
    targets: {
      tiktok: { status: "published", postUrl: "https://tiktok.com/@gu.team/video/7311", error: null, updatedAt: "2026-12-07T11:04:00Z" },
      instagram: { status: "failed", postUrl: null, error: "Instagram account is not a Business or Creator account.", updatedAt: "2026-12-07T11:06:00Z" },
      facebook: { status: "published", postUrl: "https://facebook.com/gu.team/videos/1000002", error: null, updatedAt: "2026-12-07T11:08:00Z" },
    },
    createdBy: "uid_minh",
    createdAt: "2026-12-07T11:00:00Z",
    updatedAt: "2026-12-07T11:08:00Z",
  },
  {
    id: "p_01JF8KCAPH",
    videoId: "v_01JF7ZCAPH",
    videoR2Key: "videos/v_01JF7ZCAPH/original.mp4",
    platforms: ["instagram", "tiktok"],
    caption: "Một ngày ở quán cà phê muối ☕",
    captions: {},
    youtube: null,
    tiktok: { privacyLevel: "PUBLIC_TO_EVERYONE" },
    scheduledAt: null,
    timezone: TIMEZONE,
    status: "published",
    uploadPost: { requestId: "req_33de", jobId: null, submittedAt: "2026-12-05T01:00:00Z", lastCheckedAt: "2026-12-05T01:12:00Z" },
    targets: {
      instagram: { status: "published", postUrl: "https://instagram.com/reel/Cxyz01", error: null, updatedAt: "2026-12-05T01:05:00Z" },
      tiktok: { status: "published", postUrl: "https://tiktok.com/@gu.team/video/7302", error: null, updatedAt: "2026-12-05T01:07:00Z" },
    },
    createdBy: "uid_huong",
    createdAt: "2026-12-05T01:00:00Z",
    updatedAt: "2026-12-05T01:07:00Z",
  },
  {
    id: "p_01JF8KDLAT",
    videoId: "v_01JF7ZDLAT",
    videoR2Key: "videos/v_01JF7ZDLAT/original.mp4",
    platforms: ["youtube"],
    caption: "Đà Lạt 48h",
    captions: {},
    youtube: { title: "Đà Lạt 48h – lịch trình chi tiết", description: "Đi đâu, ăn gì, ở đâu.", privacyStatus: "unlisted" },
    tiktok: null,
    scheduledAt: null,
    timezone: TIMEZONE,
    status: "failed",
    uploadPost: { requestId: "req_0a1b", jobId: null, submittedAt: "2026-12-03T10:00:00Z", lastCheckedAt: "2026-12-05T10:00:00Z" },
    targets: {
      youtube: { status: "failed", postUrl: null, error: "Status timeout: no result from Upload-Post after 48 h.", updatedAt: "2026-12-05T10:00:00Z" },
    },
    createdBy: "uid_lan",
    createdAt: "2026-12-03T10:00:00Z",
    updatedAt: "2026-12-05T10:00:00Z",
  },
  {
    id: "p_01JF8KFTRA",
    videoId: "v_01JF7ZFTRA",
    videoR2Key: "videos/v_01JF7ZFTRA/original.mp4",
    platforms: ["tiktok", "instagram", "youtube", "facebook"],
    caption: "3 công thức trà sữa tại nhà 🧋",
    captions: { tiktok: "Trà sữa homemade siêu dễ 🧋 #trasua" },
    youtube: { title: "3 công thức trà sữa homemade", description: "Nguyên liệu dễ tìm.", privacyStatus: "public" },
    tiktok: { privacyLevel: "PUBLIC_TO_EVERYONE" },
    scheduledAt: null,
    timezone: TIMEZONE,
    status: "submitted",
    uploadPost: { requestId: "req_e55f", jobId: null, submittedAt: "2026-12-10T05:00:00Z", lastCheckedAt: "2026-12-10T05:02:00Z" },
    targets: {
      tiktok: { status: "published", postUrl: "https://tiktok.com/@gu.team/video/7330", error: null, updatedAt: "2026-12-10T05:01:00Z" },
      instagram: { status: "processing", postUrl: null, error: null, updatedAt: "2026-12-10T05:02:00Z" },
      youtube: { status: "processing", postUrl: null, error: null, updatedAt: "2026-12-10T05:02:00Z" },
      facebook: { status: "pending", postUrl: null, error: null, updatedAt: "2026-12-10T05:00:00Z" },
    },
    createdBy: "uid_huong",
    createdAt: "2026-12-10T05:00:00Z",
    updatedAt: "2026-12-10T05:02:00Z",
  },
];

export const mockSettings: AppSettings = {
  uploadPostUser: "brand-main",
  defaultPlatforms: ["tiktok", "instagram", "youtube"],
  defaultTimezone: TIMEZONE,
  allowedEmailDomain: "gu-team.vn",
};

/** Files shown in the mock Google Picker. */
export const mockDriveFiles: DriveFile[] = [
  { id: "drv_1", name: "cha-gio-final.mp4", sizeBytes: 210_000_000, mimeType: "video/mp4", modifiedAt: "2026-12-09T08:00:00Z" },
  { id: "drv_2", name: "nha-trang-sunset.mp4", sizeBytes: 540_000_000, mimeType: "video/mp4", modifiedAt: "2026-12-08T14:00:00Z" },
  { id: "drv_3", name: "com-tam-review.mp4", sizeBytes: 120_000_000, mimeType: "video/mp4", modifiedAt: "2026-12-07T03:00:00Z" },
  { id: "drv_4", name: "banh-xeo-shorts.mp4", sizeBytes: 45_000_000, mimeType: "video/mp4", modifiedAt: "2026-12-06T10:30:00Z" },
  { id: "drv_5", name: "team-offsite-raw.mov", sizeBytes: 2_100_000_000, mimeType: "video/quicktime", modifiedAt: "2026-12-01T09:00:00Z" },
];
