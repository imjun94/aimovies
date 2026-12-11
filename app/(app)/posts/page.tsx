"use client";

import HistoryIcon from "@mui/icons-material/History";
import SearchIcon from "@mui/icons-material/Search";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PLATFORMS, platformMeta } from "@/components/PlatformIcon";
import { PostsTable } from "@/components/posts/PostsTable";
import { EmptyState, PageHeader } from "@/components/ui";
import { apiFetch, hasOpenPosts, usePosts } from "@/lib/client/api";
import { TIMEZONE } from "@/lib/format";
import type { Platform, PostStatus } from "@/lib/types";

type StatusTab = "all" | "open" | "scheduled" | "published" | "problems";

const TAB_FILTER: Record<StatusTab, (s: PostStatus) => boolean> = {
  all: () => true,
  open: (s) => s === "submitting" || s === "submitted",
  scheduled: (s) => s === "scheduled",
  published: (s) => s === "published",
  problems: (s) => s === "failed" || s === "partially_published",
};

/** YYYY-MM-DD of an ISO timestamp in the app timezone. */
const localDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date(iso));

export default function PostsPage() {
  const { data, error, isLoading, mutate } = usePosts();
  const posts = useMemo(() => data ?? [], [data]);
  const members = useMemo(() => [...new Map(posts.map((p) => [p.createdBy, p.createdByName])).entries()], [posts]);
  const live = hasOpenPosts(data);

  // While posts are publishing, ask the server to sync them with Upload-Post every 30 s.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(async () => {
      await apiFetch("/api/posts/sync", { method: "POST" }).catch(() => undefined);
      await mutate();
    }, 30_000);
    return () => clearInterval(timer);
  }, [live, mutate]);
  const [tab, setTab] = useState<StatusTab>("all");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [member, setMember] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");

  const base = useMemo(() => {
    const query = q.trim().toLowerCase();
    return posts.filter((p) => {
      const day = localDay(p.scheduledAt ?? p.createdAt);
      const title = p.videoTitle.toLowerCase();
      return (
        (platform === "all" || p.platforms.includes(platform)) &&
        (member === "all" || p.createdBy === member) &&
        (!from || day >= from) &&
        (!to || day <= to) &&
        (!query || p.caption.toLowerCase().includes(query) || title.includes(query))
      );
    });
  }, [posts, platform, member, from, to, q]);

  const filtered = base.filter((p) => TAB_FILTER[tab](p.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const count = (t: StatusTab) => base.filter((p) => TAB_FILTER[t](p.status)).length;

  return (
    <>
      <PageHeader
        title="Bài đăng"
        subtitle={
          <span className="inline-flex items-center gap-2">
            {live && (
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
            )}
            {live ? "Cập nhật trực tiếp: các bài đang đăng được đồng bộ với Upload-Post mỗi 30 giây khi trang này đang mở." : "Tất cả bài đăng đã được cập nhật."}
          </span>
        }
        actions={
          <Button variant="contained" startIcon={<SendOutlinedIcon />} component={Link} href="/compose">
            Bài đăng mới
          </Button>
        }
      />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white">
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" className="border-b border-slate-100 px-2">
          {(
            [
              ["all", "Tất cả"],
              ["open", "Đang xử lý"],
              ["scheduled", "Đã lên lịch"],
              ["published", "Đã đăng"],
              ["problems", "Cần xử lý"],
            ] as [StatusTab, string][]
          ).map(([value, label]) => (
            <Tab
              key={value}
              value={value}
              label={
                <span className="flex items-center gap-1.5">
                  {label}
                  <span className={`rounded-full px-1.5 text-xs ${value === "problems" && count(value) > 0 ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>
                    {count(value)}
                  </span>
                </span>
              }
            />
          ))}
        </Tabs>
        <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-5">
          <TextField
            placeholder="Tìm chú thích hoặc video"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
          />
          <TextField select label="Nền tảng" value={platform} onChange={(e) => setPlatform(e.target.value as Platform | "all")}>
            <MenuItem value="all">Tất cả nền tảng</MenuItem>
            {PLATFORMS.map((p) => (
              <MenuItem key={p} value={p}>
                {platformMeta[p].label}
              </MenuItem>
            ))}
          </TextField>
          <TextField select label="Thành viên" value={member} onChange={(e) => setMember(e.target.value)}>
            <MenuItem value="all">Mọi người</MenuItem>
            {members.map(([uid, name]) => (
              <MenuItem key={uid} value={uid}>
                {name}
              </MenuItem>
            ))}
          </TextField>
          <TextField type="date" label="Từ ngày" value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" label="Đến ngày" value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </div>
      </div>

      {error ? (
        <Alert severity="error">{error.message}</Alert>
      ) : isLoading ? (
        <Skeleton variant="rounded" height={300} />
      ) : filtered.length ? (
        <PostsTable posts={filtered} onDeleted={() => void mutate()} />
      ) : (
        <EmptyState icon={<HistoryIcon sx={{ fontSize: 44 }} />} title="Không có bài đăng nào" description="Đổi bộ lọc, hoặc tạo bài đăng mới từ thư viện." />
      )}
    </>
  );
}
