"use client";

import BoltIcon from "@mui/icons-material/Bolt";
import CheckIcon from "@mui/icons-material/Check";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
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
import { PLATFORMS, platformMeta, PlatformIcon } from "@/components/PlatformIcon";
import { useStore } from "@/components/store/MockStore";
import { EmptyState, PageHeader } from "@/components/ui";
import { VideoThumb } from "@/components/VideoThumb";
import { formatBytes, formatDuration } from "@/lib/format";
import type { Platform, TikTokPrivacy, YouTubePrivacy } from "@/lib/types";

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

function PhonePreview({ platform, caption, ytTitle, videoId }: { platform: Platform | undefined; caption: string; ytTitle: string; videoId: string | null }) {
  const { videos } = useStore();
  const video = videos.find((v) => v.id === videoId);
  return (
    <div className="mx-auto w-[260px] rounded-[2.2rem] border-[10px] border-slate-900 bg-slate-900 shadow-2xl">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[1.5rem] bg-slate-800">
        {video ? (
          <VideoThumb video={video} size="normal" className="!absolute inset-0 !aspect-auto h-full" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">Choose a video</div>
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
          <div className="mt-1 line-clamp-4 whitespace-pre-wrap text-[11px] leading-snug text-white/90">{caption || "Your caption appears here…"}</div>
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
  const { videos, posts, settings, can, createPost } = useStore();
  const readyVideos = videos.filter((v) => v.status === "ready");

  const initialVideo = readyVideos.find((v) => v.id === params.get("videoId"))?.id ?? null;
  const [videoId, setVideoId] = useState<string | null>(initialVideo);
  const [platforms, setPlatforms] = useState<Platform[]>(settings.defaultPlatforms);
  const [caption, setCaption] = useState("");
  const [custom, setCustom] = useState<Partial<Record<Platform, string>>>({});
  const [captionTab, setCaptionTab] = useState<"default" | Platform>("default");
  const [ytTitle, setYtTitle] = useState("");
  const [ytDescription, setYtDescription] = useState("");
  const [ytPrivacy, setYtPrivacy] = useState<YouTubePrivacy>("public");
  const [ttPrivacy, setTtPrivacy] = useState<TikTokPrivacy>("PUBLIC_TO_EVERYONE");
  const [when, setWhen] = useState<"now" | "schedule">("now");
  const [scheduleLocal, setScheduleLocal] = useState("");
  const [previewPlatform, setPreviewPlatform] = useState<Platform | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  // Captured once and refreshed when the schedule changes, so render stays pure.
  const [now, setNow] = useState(() => Date.now());

  const video = videos.find((v) => v.id === videoId);
  const activePreview = previewPlatform && platforms.includes(previewPlatform) ? previewPlatform : platforms[0];
  const effectiveCaption = (p: Platform | undefined) => (p && custom[p] !== undefined ? custom[p]! : caption);

  const tiktokToday = useMemo(() => {
    const today = new Date(now).toISOString().slice(0, 10);
    return posts.filter((p) => p.platforms.includes("tiktok") && (p.scheduledAt ?? p.createdAt).slice(0, 10) === today).length;
  }, [posts, now]);

  const scheduledAtIso = when === "schedule" && scheduleLocal ? `${scheduleLocal}:00${UTC_OFFSET}` : null;
  const scheduleError = useMemo(() => {
    if (when !== "schedule") return null;
    if (!scheduledAtIso) return "Pick a date and time";
    const t = new Date(scheduledAtIso).getTime();
    if (t <= now) return "Must be in the future";
    if (t > now + 365 * 86_400_000) return "Must be within 365 days";
    return null;
  }, [when, scheduledAtIso, now]);

  const errors: string[] = [];
  if (!videoId) errors.push("Choose a video");
  if (platforms.length === 0) errors.push("Choose at least one platform");
  if (!caption.trim()) errors.push("Write a default caption");
  if (platforms.includes("youtube") && !ytTitle.trim()) errors.push("YouTube needs a title");
  if (scheduleError) errors.push(scheduleError);

  if (!can.post) {
    return <EmptyState icon={<BoltIcon sx={{ fontSize: 40 }} />} title="Viewers can't create posts" description="Ask an admin to make you an editor." />;
  }

  const togglePlatform = (p: Platform) => setPlatforms((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : PLATFORMS.filter((x) => ps.includes(x) || x === p)));

  const submit = () => {
    setSubmitting(true);
    const captions: Partial<Record<Platform, string>> = {};
    for (const p of platforms) if (custom[p]?.trim()) captions[p] = custom[p]!.trim();
    const id = createPost({
      videoId: videoId!,
      platforms,
      caption: caption.trim(),
      captions,
      youtube: platforms.includes("youtube") ? { title: ytTitle.trim(), description: ytDescription, privacyStatus: ytPrivacy } : null,
      tiktok: platforms.includes("tiktok") ? { privacyLevel: ttPrivacy } : null,
      scheduledAt: scheduledAtIso,
    });
    setTimeout(() => router.push(`/posts/${id}`), 400);
  };

  // Fall back to "default" if the selected tab's platform was deselected.
  const tab: "default" | Platform = captionTab !== "default" && platforms.includes(captionTab) ? captionTab : "default";
  const tabUsesDefault = tab !== "default" && custom[tab] === undefined;
  const captionValue = tab === "default" || tabUsesDefault ? caption : custom[tab]!;
  const captionLimit = tab === "default" ? Math.min(...platforms.map((p) => CAPTION_LIMIT[p]), 63206) : CAPTION_LIMIT[tab];

  return (
    <>
      <PageHeader title="Compose post" subtitle="One video, one request to Upload-Post, published to every platform you pick." />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Section step={1} title="Video">
            <Autocomplete
              options={readyVideos}
              value={video ?? null}
              onChange={(_, v) => setVideoId(v?.id ?? null)}
              getOptionLabel={(v) => v.title}
              renderOption={(props, v) => {
                const { key, ...rest } = props;
                return (
                  <li key={key} {...rest} className={`${rest.className} !gap-3`}>
                    <VideoThumb video={v} size="compact" className="w-16 shrink-0 rounded" />
                    <div className="min-w-0">
                      <div className="truncate text-sm">{v.title}</div>
                      <div className="text-xs text-slate-500">
                        {formatDuration(v.durationSec)} · {formatBytes(v.sizeBytes)} · posted {v.postCount}×
                      </div>
                    </div>
                  </li>
                );
              }}
              renderInput={(p) => <TextField {...p} label="Choose a ready video" />}
            />
          </Section>

          <Section step={2} title="Platforms" aside={<span className="text-xs text-slate-500">Profile: {settings.uploadPostUser}</span>}>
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
                {tiktokToday} TikTok posts today. Upload-Post allows about {TIKTOK_DAILY_LIMIT} per account per day.
              </Alert>
            )}
            {platforms.includes("instagram") && (
              <Typography variant="caption" color="text.secondary" component="p" className="!mt-3">
                Instagram needs a Business or Creator account. Facebook posts go to the linked Page.
              </Typography>
            )}
          </Section>

          <Section step={3} title="Caption">
            <Tabs value={tab} onChange={(_, v) => setCaptionTab(v)} variant="scrollable" className="mb-3 border-b border-slate-100">
              <Tab value="default" label="Default" />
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
                label={`Use a different caption on ${platformMeta[tab].label}`}
              />
            )}

            <TextField
              multiline
              minRows={4}
              fullWidth
              placeholder="Write a caption. Add #hashtags and emoji 🍜"
              value={captionValue}
              disabled={tabUsesDefault}
              onChange={(e) => (tab === "default" ? setCaption(e.target.value) : setCustom((c) => ({ ...c, [tab]: e.target.value })))}
              helperText={
                tabUsesDefault
                  ? "Uses the default caption. Platforms flag duplicate content, so a tailored caption is recommended."
                  : `${captionValue.length} / ${captionLimit.toLocaleString()}`
              }
              error={captionValue.length > captionLimit}
            />
          </Section>

          {(platforms.includes("youtube") || platforms.includes("tiktok")) && (
            <Section step={4} title="Platform options">
              <div className="space-y-5">
                {platforms.includes("youtube") && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <PlatformIcon platform="youtube" fontSize="small" /> YouTube
                    </div>
                    <TextField label="Title" required fullWidth value={ytTitle} onChange={(e) => setYtTitle(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} helperText={`${ytTitle.length} / 100`} />
                    <TextField label="Description" fullWidth multiline minRows={2} value={ytDescription} onChange={(e) => setYtDescription(e.target.value)} />
                    <TextField select label="Privacy" value={ytPrivacy} onChange={(e) => setYtPrivacy(e.target.value as YouTubePrivacy)} className="w-48">
                      <MenuItem value="public">Public</MenuItem>
                      <MenuItem value="unlisted">Unlisted</MenuItem>
                      <MenuItem value="private">Private</MenuItem>
                    </TextField>
                  </div>
                )}
                {platforms.includes("tiktok") && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <PlatformIcon platform="tiktok" fontSize="small" /> TikTok
                    </div>
                    <TextField select label="Who can view" value={ttPrivacy} onChange={(e) => setTtPrivacy(e.target.value as TikTokPrivacy)} className="w-64">
                      <MenuItem value="PUBLIC_TO_EVERYONE">Everyone</MenuItem>
                      <MenuItem value="MUTUAL_FOLLOW_FRIENDS">Friends</MenuItem>
                      <MenuItem value="FOLLOWER_OF_CREATOR">Followers</MenuItem>
                      <MenuItem value="SELF_ONLY">Only me</MenuItem>
                    </TextField>
                  </div>
                )}
              </div>
            </Section>
          )}

          <Section step={platforms.includes("youtube") || platforms.includes("tiktok") ? 5 : 4} title="When">
            <ToggleButtonGroup exclusive value={when} onChange={(_, v) => v && setWhen(v)} size="small" className="mb-4">
              <ToggleButton value="now" className="!px-4">
                <BoltIcon fontSize="small" className="mr-1" /> Post now
              </ToggleButton>
              <ToggleButton value="schedule" className="!px-4">
                <EventOutlinedIcon fontSize="small" className="mr-1" /> Schedule
              </ToggleButton>
            </ToggleButtonGroup>
            {when === "schedule" && (
              <div className="flex flex-wrap items-start gap-3">
                <TextField
                  type="datetime-local"
                  label="Publish at"
                  value={scheduleLocal}
                  onChange={(e) => {
                    setScheduleLocal(e.target.value);
                    setNow(Date.now());
                  }}
                  error={!!scheduleLocal && !!scheduleError}
                  helperText={scheduleLocal && scheduleError ? scheduleError : " "}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField label="Timezone" value={settings.defaultTimezone} disabled className="w-52" />
              </div>
            )}
          </Section>
        </div>

        <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <Typography variant="subtitle1">Preview</Typography>
              <div className="flex gap-1">
                {platforms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPreviewPlatform(p)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${activePreview === p ? "border-indigo-500 bg-indigo-50" : "border-slate-200"}`}
                    aria-label={`Preview ${platformMeta[p].label}`}
                  >
                    <PlatformIcon platform={p} sx={{ fontSize: 16 }} />
                  </button>
                ))}
              </div>
            </div>
            <PhonePreview platform={activePreview} caption={effectiveCaption(activePreview)} ytTitle={ytTitle} videoId={videoId} />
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
                Ready to {when === "now" ? "publish" : "schedule"} on <b>{platforms.map((p) => platformMeta[p].label).join(", ")}</b>.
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
              {submitting ? "Submitting…" : when === "now" ? "Post now" : "Schedule post"}
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
