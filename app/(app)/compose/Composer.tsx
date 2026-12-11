"use client";

import BoltIcon from "@mui/icons-material/Bolt";
import CheckIcon from "@mui/icons-material/Check";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CircularProgress from "@mui/material/CircularProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useRouter, useSearchParams } from "next/navigation";
import { io } from "next/cache";
import { use, useMemo, useState, type ReactNode } from "react";
import { useDriveLinkOutcome } from "@/components/DriveButton";
import { EMPTY_DETAILS } from "@/components/VideoDetailsFields";
import { platformMeta, PlatformIcon } from "@/components/PlatformIcon";
import { useNotify } from "@/components/providers/ToastProvider";
import { PageHeader } from "@/components/ui";
import { VideoThumb, type ThumbVideo } from "@/components/VideoThumb";
import { apiFetch, useConfig, useLibraryVideos, usePosts } from "@/lib/client/api";
import { useIngestJobs } from "@/lib/client/ingest";
import { formatVideoTitle } from "@/lib/format";
import type { CreatePostInput, VideoDetails } from "@/lib/schemas";
import { PLATFORMS, type Platform, type Post, type TikTokPrivacy, type YouTubePrivacy } from "@/lib/types";
import { VideoSourceSection, type VideoSource } from "./VideoSourceSection";

const CAPTION_LIMIT: Record<Platform, number> = { tiktok: 2200, instagram: 2200, youtube: 5000, facebook: 63206 };
const TIKTOK_DAILY_LIMIT = 15; // §9.4
const UTC_OFFSET = "+07:00"; // Asia/Ho_Chi_Minh, no DST

function Section({ step, title, children, aside }: { step: number; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-600">{step}</span>
        <Typography variant="subtitle1">{title}</Typography>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {children}
    </Card>
  );
}

function PhonePreview({ platform, caption, ytTitle, video, progress }: { platform: Platform | undefined; caption: string; ytTitle: string; video: ThumbVideo | null; progress: number | null }) {
  return (
    <div className="mx-auto w-[260px] rounded-[2.2rem] border-[10px] border-slate-900 bg-slate-900 shadow-2xl">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[1.5rem] bg-slate-800">
        {video ? (
          <VideoThumb video={video} progress={progress} size="normal" className="!absolute inset-0 !aspect-auto h-full" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">Chọn một video</div>
        )}
        {platform && (
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-1 text-[11px] font-semibold">
            <PlatformIcon platform={platform} sx={{ fontSize: 14 }} /> {platformMeta[platform].label}
          </div>
        )}
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 flex-col gap-4 text-white">
          <FavoriteBorderIcon fontSize="small" />
          <ChatBubbleOutlineIcon fontSize="small" />
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-10 text-white">
          <div className="text-xs font-semibold">@gu.team</div>
          {platform === "youtube" && ytTitle && <div className="mt-1 line-clamp-2 text-xs font-semibold">{ytTitle}</div>}
          <div className="mt-1 line-clamp-4 whitespace-pre-wrap text-[11px] leading-snug text-white/90">{caption || "Chú thích của bạn sẽ hiện ở đây…"}</div>
        </div>
      </div>
    </div>
  );
}

export function Composer() {
  // The composer reads the current time (schedule validation), so keep it out of prerenders.
  use(io());
  const params = useSearchParams();
  const router = useRouter();
  const notify = useNotify();
  useDriveLinkOutcome();
  const { data: config } = useConfig();
  const { data: libraryVideos } = useLibraryVideos();
  const { data: posts } = usePosts();

  const initialLibraryVideo = params.get("videoId");
  // ?source=drive: back from linking Google Drive, so reopen the Drive tab.
  const [source, setSource] = useState<VideoSource>(initialLibraryVideo ? "library" : params.get("source") === "drive" ? "drive" : "computer");
  const [libraryVideoId, setLibraryVideoId] = useState<string | null>(initialLibraryVideo);
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  // Composer uploads stay "pending" until the post decides whether they're kept (saveToLibrary).
  const { jobs, uploadFile, importDriveFile, dismiss } = useIngestJobs({ saveToLibrary: false, onError: (m) => notify(m, "error") });
  const [details, setDetails] = useState<VideoDetails>(EMPTY_DETAILS);
  // Every platform is selected by default.
  const [platforms, setPlatforms] = useState<Platform[]>([...PLATFORMS]);
  // null = start from "Name | Episode" of the chosen video; a string once edited.
  const [captionDraft, setCaptionDraft] = useState<string | null>(null);
  const [custom, setCustom] = useState<Partial<Record<Platform, string>>>({});
  const [captionTab, setCaptionTab] = useState<"default" | Platform>("default");
  // null = follow the default "Name | Episode" of the chosen video; a string once edited.
  const [ytTitleDraft, setYtTitleDraft] = useState<string | null>(null);
  const [ytDescription, setYtDescription] = useState("");
  const [ytPrivacy, setYtPrivacy] = useState<YouTubePrivacy>("public");
  const [ttPrivacy, setTtPrivacy] = useState<TikTokPrivacy | "default">("default");
  const [when, setWhen] = useState<"now" | "schedule">("now");
  const [scheduleLocal, setScheduleLocal] = useState("");
  const [previewPlatform, setPreviewPlatform] = useState<Platform | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  // Captured once and refreshed when the schedule changes, so render stays pure.
  const [now, setNow] = useState(() => Date.now());

  const job = source === "library" ? undefined : jobs.find((j) => j.source === (source === "drive" ? "drive" : "upload"));
  const selectedVideo = source === "library" ? (libraryVideos?.find((v) => v.id === libraryVideoId && v.status === "ready") ?? null) : (job?.video ?? null);
  const previewVideo: ThumbVideo | null =
    selectedVideo ?? (job?.phase === "transferring" ? { id: job.key, status: job.source === "drive" ? "importing" : "uploading", source: job.source, durationSec: null } : null);
  const defaultTitle = selectedVideo ? formatVideoTitle(selectedVideo.name, selectedVideo.episode) : details.name.trim() ? formatVideoTitle(details.name.trim(), details.episode.trim()) : "";
  const ytTitle = ytTitleDraft ?? defaultTitle.slice(0, 100);
  const caption = captionDraft ?? defaultTitle;
  const activePreview = previewPlatform && platforms.includes(previewPlatform) ? previewPlatform : platforms[0];
  const effectiveCaption = (p: Platform | undefined) => (p && custom[p] !== undefined ? custom[p]! : caption);

  const tiktokToday = useMemo(() => {
    const today = new Date(now).toISOString().slice(0, 10);
    return (posts ?? []).filter((p) => p.platforms.includes("tiktok") && (p.scheduledAt ?? p.createdAt).slice(0, 10) === today).length;
  }, [posts, now]);

  const scheduledAtIso = when === "schedule" && scheduleLocal ? `${scheduleLocal}:00${UTC_OFFSET}` : null;
  const scheduleError = useMemo(() => {
    if (when !== "schedule") return null;
    if (!scheduledAtIso) return "Chọn ngày và giờ";
    const t = new Date(scheduledAtIso).getTime();
    if (t <= now) return "Phải là thời điểm trong tương lai";
    const maxDays = config?.maxScheduleDays ?? 6;
    if (t > now + maxDays * 86_400_000) return `Phải trong vòng ${maxDays} ngày tới`;
    return null;
  }, [when, scheduledAtIso, now, config?.maxScheduleDays]);

  const errors: string[] = [];
  if (job?.phase === "transferring") errors.push(job.source === "drive" ? "Chờ sao chép từ Drive xong" : "Chờ tải lên xong");
  else if (!selectedVideo) errors.push("Chọn một video");
  if (platforms.length === 0) errors.push("Chọn ít nhất một nền tảng");
  if (!caption.trim()) errors.push("Viết chú thích mặc định");
  if (platforms.includes("youtube") && !ytTitle.trim()) errors.push("YouTube cần có tiêu đề");
  if (scheduleError) errors.push(scheduleError);

  const togglePlatform = (p: Platform) => setPlatforms((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : PLATFORMS.filter((x) => ps.includes(x) || x === p)));

  const submit = async () => {
    if (!selectedVideo) return;
    setSubmitting(true);
    const captions: Partial<Record<Platform, string>> = {};
    for (const p of platforms) if (custom[p]?.trim()) captions[p] = custom[p]!.trim();
    const body: CreatePostInput = {
      videoId: selectedVideo.id,
      saveToLibrary: source === "library" || saveToLibrary,
      platforms,
      caption: caption.trim(),
      captions,
      youtube: platforms.includes("youtube") ? { title: ytTitle.trim(), description: ytDescription, privacyStatus: ytPrivacy } : null,
      tiktok: platforms.includes("tiktok") ? { privacyLevel: ttPrivacy === "default" ? null : ttPrivacy } : null,
      scheduledAt: scheduledAtIso,
    };
    try {
      const post = await apiFetch<Post>("/api/posts", { body });
      if (post.status === "failed") notify(post.error ?? "Đăng thất bại", "error");
      else notify(post.status === "scheduled" ? "Đã lên lịch bài đăng" : "Đã gửi tới Upload-Post. Đang đăng…");
      router.push(`/posts/${post.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không tạo được bài đăng", "error");
      setSubmitting(false);
    }
  };

  // Fall back to "default" if the selected tab's platform was deselected.
  const tab: "default" | Platform = captionTab !== "default" && platforms.includes(captionTab) ? captionTab : "default";
  const tabUsesDefault = tab !== "default" && custom[tab] === undefined;
  const captionValue = tab === "default" || tabUsesDefault ? caption : custom[tab]!;
  const captionLimit = tab === "default" ? Math.min(...platforms.map((p) => CAPTION_LIMIT[p]), 63206) : CAPTION_LIMIT[tab];

  return (
    <>
      <PageHeader title="Bài đăng mới" subtitle="Chọn video, viết chú thích và đăng lên TikTok, Instagram, YouTube và Facebook cùng lúc." />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Section step={1} title="Video">
            <VideoSourceSection
              source={source}
              onSourceChange={setSource}
              saveToLibrary={saveToLibrary}
              onSaveToLibraryChange={setSaveToLibrary}
              job={job}
              details={details}
              onDetailsChange={setDetails}
              onUpload={(file) => uploadFile(file, { name: details.name.trim(), episode: details.episode.trim() })}
              onImportDrive={(picked) => void importDriveFile(picked, { name: details.name.trim(), episode: details.episode.trim() })}
              onChooseAgain={() => job && dismiss(job.key)}
              libraryVideos={libraryVideos}
              libraryVideoId={libraryVideoId}
              onLibraryVideoChange={setLibraryVideoId}
            />
          </Section>

          <Section step={2} title="Nền tảng" aside={config && <span className="text-xs text-slate-500">Hồ sơ Upload-Post: {config.uploadPostUser}</span>}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {PLATFORMS.map((p) => {
                const on = platforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`relative flex flex-col items-center gap-2 rounded-xl border-2 p-4 transition-all ${
                      on ? "border-indigo-500 bg-indigo-50/60" : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    {on && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white">
                        <CheckIcon sx={{ fontSize: 14 }} />
                      </span>
                    )}
                    <PlatformIcon platform={p} sx={{ fontSize: 30 }} />
                    <span className="text-sm font-semibold">{platformMeta[p].label}</span>
                  </button>
                );
              })}
            </div>
            {platforms.includes("tiktok") && tiktokToday >= TIKTOK_DAILY_LIMIT - 3 && (
              <Alert severity="warning" className="!mt-4">
                Hôm nay đã có {tiktokToday} bài đăng TikTok. Upload-Post cho phép khoảng {TIKTOK_DAILY_LIMIT} bài mỗi tài khoản mỗi ngày.
              </Alert>
            )}
            {platforms.includes("instagram") && (
              <Typography variant="caption" color="text.secondary" component="p" className="!mt-3">
                Instagram cần tài khoản Business hoặc Creator. Bài đăng Facebook sẽ lên Trang đã liên kết.
              </Typography>
            )}
          </Section>

          <Section step={3} title="Chú thích">
            <Tabs value={tab} onChange={(_, v) => setCaptionTab(v)} variant="scrollable" className="mb-3 border-b border-slate-100">
              <Tab value="default" label="Mặc định" />
              {platforms.map((p) => (
                <Tab
                  key={p}
                  value={p}
                  iconPosition="start"
                  icon={<PlatformIcon platform={p} sx={{ fontSize: 16 }} />}
                  label={
                    <span className="flex items-center gap-1">
                      {platformMeta[p].label}
                      {custom[p] !== undefined && <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />}
                    </span>
                  }
                  sx={{ minHeight: 48 }}
                />
              ))}
            </Tabs>

            {tab !== "default" && (
              <FormControlLabel
                className="!mb-2"
                control={
                  <Switch
                    checked={!tabUsesDefault}
                    onChange={(e) =>
                      setCustom((c) => {
                        const next = { ...c };
                        if (e.target.checked) next[tab] = caption;
                        else delete next[tab];
                        return next;
                      })
                    }
                  />
                }
                label={`Dùng chú thích riêng cho ${platformMeta[tab].label}`}
              />
            )}

            <TextField
              multiline
              minRows={4}
              fullWidth
              placeholder="Viết chú thích. Thêm #hashtag và emoji 🍜"
              value={captionValue}
              disabled={tabUsesDefault}
              onChange={(e) => (tab === "default" ? setCaptionDraft(e.target.value) : setCustom((c) => ({ ...c, [tab]: e.target.value })))}
              helperText={
                tabUsesDefault
                  ? "Đang dùng chú thích mặc định. Các nền tảng có thể đánh dấu nội dung trùng lặp, nên dùng chú thích riêng."
                  : `${captionValue.length} / ${captionLimit.toLocaleString()}`
              }
              error={captionValue.length > captionLimit}
            />
          </Section>

          {(platforms.includes("youtube") || platforms.includes("tiktok")) && (
            <Section step={4} title="Tuỳ chọn nền tảng">
              <div className="space-y-5">
                {platforms.includes("youtube") && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <PlatformIcon platform="youtube" fontSize="small" /> YouTube
                    </div>
                    <TextField label="Tiêu đề" required fullWidth value={ytTitle} onChange={(e) => setYtTitleDraft(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} helperText={`${ytTitle.length} / 100${ytTitleDraft === null && ytTitle ? " · mặc định: Tên phim | Tập" : ""}`} />
                    <TextField label="Mô tả" fullWidth multiline minRows={2} value={ytDescription} onChange={(e) => setYtDescription(e.target.value)} />
                    <TextField select label="Quyền riêng tư" value={ytPrivacy} onChange={(e) => setYtPrivacy(e.target.value as YouTubePrivacy)} className="w-48">
                      <MenuItem value="public">Công khai</MenuItem>
                      <MenuItem value="unlisted">Không công khai</MenuItem>
                      <MenuItem value="private">Riêng tư</MenuItem>
                    </TextField>
                  </div>
                )}
                {platforms.includes("tiktok") && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <PlatformIcon platform="tiktok" fontSize="small" /> TikTok
                    </div>
                    <TextField select label="Ai có thể xem" value={ttPrivacy} onChange={(e) => setTtPrivacy(e.target.value as TikTokPrivacy | "default")} className="w-64">
                      <MenuItem value="default">Mặc định của tài khoản</MenuItem>
                      <MenuItem value="PUBLIC_TO_EVERYONE">Mọi người</MenuItem>
                      <MenuItem value="MUTUAL_FOLLOW_FRIENDS">Bạn bè</MenuItem>
                      <MenuItem value="FOLLOWER_OF_CREATOR">Người theo dõi</MenuItem>
                      <MenuItem value="SELF_ONLY">Chỉ mình tôi</MenuItem>
                    </TextField>
                  </div>
                )}
              </div>
            </Section>
          )}

          <Section step={platforms.includes("youtube") || platforms.includes("tiktok") ? 5 : 4} title="Thời gian">
            <ToggleButtonGroup exclusive value={when} onChange={(_, v) => v && setWhen(v)} size="small" className="mb-4">
              <ToggleButton value="now" className="!px-4">
                <BoltIcon fontSize="small" className="mr-1" /> Đăng ngay
              </ToggleButton>
              <ToggleButton value="schedule" className="!px-4">
                <EventOutlinedIcon fontSize="small" className="mr-1" /> Lên lịch
              </ToggleButton>
            </ToggleButtonGroup>
            {when === "schedule" && (
              <div className="flex flex-wrap items-start gap-3">
                <TextField
                  type="datetime-local"
                  label="Đăng lúc"
                  value={scheduleLocal}
                  onChange={(e) => {
                    setScheduleLocal(e.target.value);
                    setNow(Date.now());
                  }}
                  error={!!scheduleLocal && !!scheduleError}
                  helperText={scheduleLocal && scheduleError ? scheduleError : " "}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField label="Múi giờ" value={config?.timezone ?? ""} disabled className="w-52" />
              </div>
            )}
          </Section>
        </div>

        <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <Typography variant="subtitle1">Xem trước</Typography>
              <div className="flex gap-1">
                {platforms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPreviewPlatform(p)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${activePreview === p ? "border-indigo-500 bg-indigo-50" : "border-slate-200"}`}
                    aria-label={`Xem trước ${platformMeta[p].label}`}
                  >
                    <PlatformIcon platform={p} sx={{ fontSize: 16 }} />
                  </button>
                ))}
              </div>
            </div>
            <PhonePreview platform={activePreview} caption={effectiveCaption(activePreview)} ytTitle={ytTitle} video={previewVideo} progress={job?.progress ?? null} />
          </Card>

          <Card className="p-5">
            {errors.length > 0 ? (
              <ul className="mb-4 space-y-1 text-sm text-slate-500">
                {errors.map((e) => (
                  <li key={e} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-300" /> {e}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-sm text-slate-600">
                Sẵn sàng {when === "now" ? "đăng" : "lên lịch"} lên <b>{platforms.map((p) => platformMeta[p].label).join(", ")}</b>.
              </p>
            )}
            <Button
              fullWidth
              size="large"
              variant="contained"
              disabled={errors.length > 0 || submitting}
              onClick={submit}
              startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : when === "now" ? <BoltIcon /> : <EventOutlinedIcon />}
            >
              {submitting ? "Đang gửi…" : when === "now" ? "Đăng ngay" : "Lên lịch đăng"}
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
