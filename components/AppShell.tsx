"use client";

import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutlineOutlined";
import HistoryIcon from "@mui/icons-material/History";
import LogoutIcon from "@mui/icons-material/Logout";
import MenuIcon from "@mui/icons-material/Menu";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import Avatar from "@mui/material/Avatar";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { useStore } from "@/components/store/MockStore";
import { signOutSession } from "@/lib/auth/client";
import type { Role } from "@/lib/types";

const NAV = [
  { href: "/library", label: "Library", Icon: VideoLibraryOutlinedIcon },
  { href: "/compose", label: "Compose", Icon: AddCircleOutlineIcon, needs: "post" as const },
  { href: "/posts", label: "Posts", Icon: HistoryIcon },
];

const SIDEBAR_WIDTH = 248;

function initials(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .slice(-2)
    .join("")
    .toUpperCase();
}

function NavLinks({ active, onNavigate }: { active: string | null; onNavigate?: () => void }) {
  const { can } = useStore();
  return (
    <nav className="flex flex-col gap-1 px-3">
      {NAV.filter((n) => !n.needs || can[n.needs]).map(({ href, label, Icon }) => {
        const isActive = active?.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              isActive ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon fontSize="small" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNavLinks(props: { onNavigate?: () => void }) {
  return <NavLinks active={usePathname()} {...props} />;
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { settings, posts } = useStore();
  const scheduled = posts.filter((p) => p.status === "scheduled").length;
  return (
    <div className="flex h-full flex-col bg-slate-900 text-white">
      <Link href="/library" className="flex items-center gap-2.5 px-6 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-pink-500 text-sm font-black">
          GU
        </span>
        <span>
          <span className="block text-sm font-bold leading-tight">GU Team</span>
          <span className="block text-xs text-slate-400">Video Studio</span>
        </span>
      </Link>
      <Suspense fallback={<NavLinks active={null} />}>
        <ActiveNavLinks onNavigate={onNavigate} />
      </Suspense>
      <div className="mt-auto space-y-3 p-4">
        <div className="rounded-xl bg-white/5 p-3 text-xs text-slate-300">
          <div className="mb-1 font-semibold text-white">Upload-Post profile</div>
          <div className="font-mono">{settings.uploadPostUser}</div>
          <div className="mt-2 text-slate-400">
            {scheduled} scheduled post{scheduled === 1 ? "" : "s"}
          </div>
        </div>
      </div>
    </div>
  );
}

function UserMenu() {
  const { me, setMyRole } = useStore();
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    await signOutSession();
    router.replace("/login");
    router.refresh();
  };
  return (
    <>
      <Button
        onClick={(e) => setAnchor(e.currentTarget)}
        color="inherit"
        className="!gap-2 !rounded-full !py-1 !pl-1 !pr-3"
        startIcon={
          <Avatar src={me.photoURL ?? undefined} alt="" slotProps={{ img: { referrerPolicy: "no-referrer" } }} sx={{ width: 30, height: 30, fontSize: 13, bgcolor: "primary.main" }}>
            {initials(me.displayName)}
          </Avatar>
        }
      >
        <span className="hidden text-left sm:block">
          <span className="block text-sm leading-tight">{me.displayName}</span>
          <span className="block text-xs font-normal capitalize text-slate-500">{me.role}</span>
        </span>
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { minWidth: 240 } } }}>
        <div className="px-4 py-2">
          <Typography variant="subtitle2">{me.displayName}</Typography>
          <Typography variant="caption" color="text.secondary">
            {me.email}
          </Typography>
        </div>
        <Divider />
        <ListSubheader sx={{ lineHeight: "32px" }}>Preview as role (mock)</ListSubheader>
        {(["admin", "editor", "viewer"] as Role[]).map((r) => (
          <MenuItem
            key={r}
            selected={me.role === r}
            onClick={() => {
              setMyRole(r);
              setAnchor(null);
            }}
          >
            <ListItemText primary={<span className="capitalize">{r}</span>} />
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={signOut} disabled={signingOut}>
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          {signingOut ? "Signing out…" : "Sign out"}
        </MenuItem>
      </Menu>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { me } = useStore();
  return (
    <div className="flex min-h-screen">
      <aside className="hidden shrink-0 lg:block" style={{ width: SIDEBAR_WIDTH }}>
        <div className="fixed inset-y-0 left-0" style={{ width: SIDEBAR_WIDTH }}>
          <Sidebar />
        </div>
      </aside>
      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} className="lg:hidden" slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH } } }}>
        <Sidebar onNavigate={() => setMobileOpen(false)} />
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur sm:px-6">
          <IconButton className="lg:!hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <MenuIcon />
          </IconButton>
          <Chip size="small" label="Mock data" color="warning" variant="outlined" />
          {me.role === "viewer" && <Chip size="small" label="Read-only" variant="outlined" />}
          <div className="ml-auto">
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
