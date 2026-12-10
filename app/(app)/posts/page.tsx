"use client";

import HistoryIcon from "@mui/icons-material/History";
import SearchIcon from "@mui/icons-material/Search";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PLATFORMS, platformMeta } from "@/components/PlatformIcon";
import { PostsTable } from "@/components/posts/PostsTable";
import { useStore } from "@/components/store/MockStore";
import { EmptyState, PageHeader } from "@/components/ui";
import { TIMEZONE } from "@/lib/mock-data";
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
  const { posts, members, videos, can } = useStore();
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
      const title = videos.find((v) => v.id === p.videoId)?.title.toLowerCase() ?? "";
      return (
        (platform === "all" || p.platforms.includes(platform)) &&
        (member === "all" || p.createdBy === member) &&
        (!from || day >= from) &&
        (!to || day <= to) &&
        (!query || p.caption.toLowerCase().includes(query) || title.includes(query))
      );
    });
  }, [posts, videos, platform, member, from, to, q]);

  const filtered = base.filter((p) => TAB_FILTER[tab](p.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const count = (t: StatusTab) => base.filter((p) => TAB_FILTER[t](p.status)).length;

  return (
    <>
      <PageHeader
        title="Posts"
        subtitle={
          <span className="inline-flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live status: open posts sync with Upload-Post every 30 s while this page is open.
          </span>
        }
        actions={
          can.post && (
            <Button variant="contained" startIcon={<SendOutlinedIcon />} component={Link} href="/compose">
              New post
            </Button>
          )
        }
      />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white">
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" className="border-b border-slate-100 px-2">
          {(
            [
              ["all", "All"],
              ["open", "Processing"],
              ["scheduled", "Scheduled"],
              ["published", "Published"],
              ["problems", "Needs attention"],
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
            placeholder="Search caption or video"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
          />
          <TextField select label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value as Platform | "all")}>
            <MenuItem value="all">All platforms</MenuItem>
            {PLATFORMS.map((p) => (
              <MenuItem key={p} value={p}>
                {platformMeta[p].label}
              </MenuItem>
            ))}
          </TextField>
          <TextField select label="Member" value={member} onChange={(e) => setMember(e.target.value)}>
            <MenuItem value="all">Everyone</MenuItem>
            {members.map((m) => (
              <MenuItem key={m.uid} value={m.uid}>
                {m.displayName}
              </MenuItem>
            ))}
          </TextField>
          <TextField type="date" label="From" value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" label="To" value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </div>
      </div>

      {filtered.length ? (
        <PostsTable posts={filtered} />
      ) : (
        <EmptyState icon={<HistoryIcon sx={{ fontSize: 44 }} />} title="No posts here" description="Change the filters, or create a new post from the library." />
      )}
    </>
  );
}
