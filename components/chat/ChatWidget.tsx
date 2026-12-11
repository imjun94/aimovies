"use client";

import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutlined";
import CloseIcon from "@mui/icons-material/Close";
import SendIcon from "@mui/icons-material/Send";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Badge from "@mui/material/Badge";
import CircularProgress from "@mui/material/CircularProgress";
import Fab from "@mui/material/Fab";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import { limitToLast, onValue, orderByKey, query, ref } from "firebase/database";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSessionUser } from "@/components/auth/SessionProvider";
import { acquireChat, isChatConfigured, leaveChat, markRead, releaseChat, sendMessage, type ChatConnection } from "@/lib/chat/client";
import { HISTORY_LIMIT, MAX_MESSAGE_LENGTH, MESSAGES_PATH, type ChatMessage, type ChatUser } from "@/lib/chat/model";
import { useChatUsers } from "@/lib/client/api";
import { TIMEZONE } from "@/lib/format";

const timeFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TIMEZONE, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
const fullFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TIMEZONE, dateStyle: "medium", timeStyle: "short" });

const PERMISSION_HINT = "Không đọc được dữ liệu chat. Kiểm tra Realtime Database rules (database.rules.json) đã được publish chưa.";

/** Live chat state for this tab: who's online, the team thread, and what this user has read. */
function useTeamChat() {
  const [connection, setConnection] = useState<ChatConnection | null>(null);
  const [error, setError] = useState<string | null>(isChatConfigured ? null : "Chat chưa được cấu hình (NEXT_PUBLIC_FIREBASE_DATABASE_URL).");
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [lastRead, setLastRead] = useState<number | null>(null);

  useEffect(() => {
    if (!isChatConfigured) return;
    let active = true;
    acquireChat(() => {
      // Signed out in another tab: this tab goes offline too.
      void leaveChat();
      setConnection(null);
      setError("Bạn đã đăng xuất ở một tab khác.");
    })
      .then((c) => active && setConnection(c))
      .catch((err) => {
        console.error("[chat] connect failed", err);
        if (active) setError("Không kết nối được chat. Thử tải lại trang.");
      });
    return () => {
      active = false;
      releaseChat();
    };
  }, []);

  useEffect(() => {
    if (!connection) return;
    const fail = (err: Error) => {
      console.error("[chat]", err);
      setError(PERMISSION_HINT);
    };
    const stops = [
      onValue(ref(connection.db, "presence"), (snap) => setOnline(new Set(Object.keys(snap.val() ?? {}))), fail),
      onValue(
        query(ref(connection.db, MESSAGES_PATH), orderByKey(), limitToLast(HISTORY_LIMIT)),
        (snap) => {
          const list: ChatMessage[] = [];
          snap.forEach((child) => {
            list.push({ id: child.key!, ...(child.val() as Omit<ChatMessage, "id">) });
          });
          setMessages(list);
        },
        fail,
      ),
      onValue(ref(connection.db, `reads/${connection.uid}`), (snap) => setLastRead((snap.val() as number | null) ?? 0), fail),
    ];
    return () => stops.forEach((stop) => stop());
  }, [connection]);

  const unread = connection && messages && lastRead !== null ? messages.filter((m) => m.from !== connection.uid && m.at > lastRead).length : 0;

  return { connection, error, online, messages, lastRead, unread };
}

/** Floating chat bubble with the unread count; opens the team chat (members + one shared thread). */
export function ChatWidget() {
  const chat = useTeamChat();
  const [open, setOpen] = useState(false);
  const { connection, unread } = chat;

  // Reading = the chat is open in a visible tab. Mark the thread read whenever that's true and there's something new.
  useEffect(() => {
    if (!open || !connection || unread === 0) return;
    const read = () => document.visibilityState === "visible" && void markRead(connection).catch(() => undefined);
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [open, connection, unread]);

  return (
    <>
      {open && <ChatPanel chat={chat} onClose={() => setOpen(false)} />}
      <div className="fixed bottom-4 right-4 z-[1250] sm:bottom-6 sm:right-6">
        <Tooltip title={open ? "Đóng chat" : unread ? `${unread} tin nhắn mới` : "Chat với team"} placement="left">
          <Fab color="primary" onClick={() => setOpen((o) => !o)} aria-label={open ? "Đóng chat" : "Mở chat"}>
            <Badge badgeContent={open ? 0 : unread} max={99} color="error" overlap="circular">
              {open ? <CloseIcon /> : <ChatBubbleOutlineIcon />}
            </Badge>
          </Fab>
        </Tooltip>
      </div>
    </>
  );
}

type TeamChat = ReturnType<typeof useTeamChat>;

function ChatPanel({ chat, onClose }: { chat: TeamChat; onClose: () => void }) {
  const me = useSessionUser();
  const { data: users } = useChatUsers();
  const onlineCount = users?.filter((u) => chat.online.has(u.uid)).length ?? 0;

  return (
    <Paper
      elevation={12}
      className="fixed bottom-24 right-4 z-[1250] flex flex-col overflow-hidden !rounded-2xl sm:right-6"
      style={{ width: "min(820px, calc(100vw - 2rem))", height: "min(600px, calc(100vh - 8rem))" }}
    >
      <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        <ChatBubbleOutlineIcon fontSize="small" className="text-indigo-600" />
        <span className="font-semibold">Chat team</span>
        <span className="text-xs text-slate-500">· {onlineCount} đang online</span>
        <IconButton size="small" onClick={onClose} className="!ml-auto" aria-label="Đóng chat">
          <CloseIcon fontSize="small" />
        </IconButton>
      </div>
      <div className="flex min-h-0 flex-1">
        <MemberList users={users} online={chat.online} meUid={me.uid} />
        <Thread chat={chat} users={users} />
      </div>
    </Paper>
  );
}

function PresenceAvatar({ user, online, size = 36 }: { user: Pick<ChatUser, "displayName" | "photoURL">; online: boolean; size?: number }) {
  return (
    <Badge
      overlap="circular"
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      variant="dot"
      sx={{ "& .MuiBadge-dot": { backgroundColor: online ? "#10b981" : "#cbd5e1", boxShadow: "0 0 0 2px #fff", width: 10, height: 10, borderRadius: "50%" } }}
    >
      <Avatar src={user.photoURL ?? undefined} alt="" slotProps={{ img: { referrerPolicy: "no-referrer" } }} sx={{ width: size, height: size, fontSize: size * 0.4 }}>
        {user.displayName.slice(0, 1).toUpperCase()}
      </Avatar>
    </Badge>
  );
}

/** Left panel: everyone in the team, online first. */
function MemberList({ users, online, meUid }: { users: ChatUser[] | undefined; online: Set<string>; meUid: string }) {
  const sorted = useMemo(
    () => [...(users ?? [])].sort((a, b) => Number(b.uid === meUid) - Number(a.uid === meUid) || Number(online.has(b.uid)) - Number(online.has(a.uid)) || a.displayName.localeCompare(b.displayName)),
    [users, online, meUid],
  );

  return (
    <div className="w-16 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 sm:w-56">
      <div className="hidden px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:block">Thành viên</div>
      {!users ? (
        <div className="flex justify-center p-4">
          <CircularProgress size={20} />
        </div>
      ) : (
        sorted.map((u) => {
          const isOnline = online.has(u.uid);
          return (
            <Tooltip key={u.uid} title={`${u.displayName} · ${isOnline ? "đang online" : "offline"}`} placement="right">
              <div className="flex items-center gap-3 px-3 py-2 sm:px-4">
                <PresenceAvatar user={u} online={isOnline} />
                <div className="hidden min-w-0 sm:block">
                  <div className="truncate text-sm font-medium">
                    {u.displayName}
                    {u.uid === meUid && <span className="font-normal text-slate-500"> (bạn)</span>}
                  </div>
                  <div className={`text-xs ${isOnline ? "text-emerald-600" : "text-slate-400"}`}>{isOnline ? "Đang online" : "Offline"}</div>
                </div>
              </div>
            </Tooltip>
          );
        })
      )}
    </div>
  );
}

const sameDay = (a: number, b: number) => dayFmt.format(a) === dayFmt.format(b);

/** Right panel: the team's single thread and the message box. */
function Thread({ chat, users }: { chat: TeamChat; users: ChatUser[] | undefined }) {
  const { connection, messages, error, online } = chat;
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const byUid = useMemo(() => new Map((users ?? []).map((u) => [u.uid, u])), [users]);

  // Follow new messages when the reader is already at the bottom (or just sent one).
  const lastId = messages?.at(-1)?.id;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (nearBottom || messages?.at(-1)?.from === connection?.uid) el.scrollTop = el.scrollHeight;
  }, [lastId, messages, connection]);

  // Start at the newest message when the panel opens.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, []);

  const send = async () => {
    if (!connection || !draft.trim() || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await sendMessage(connection, draft);
      setDraft("");
    } catch (err) {
      console.error("[chat] send failed", err);
      setSendError("Không gửi được tin nhắn. Thử lại.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-3">
        {error ? (
          <Alert severity="warning">{error}</Alert>
        ) : !messages ? (
          <div className="flex h-full items-center justify-center">
            <CircularProgress size={24} />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-sm text-slate-500">Chưa có tin nhắn nào. Gửi lời chào đến cả team nhé!</div>
        ) : (
          messages.map((m, i) => {
            const prev = messages[i - 1];
            const mine = m.from === connection?.uid;
            const newDay = !prev || !sameDay(prev.at, m.at);
            const startsGroup = newDay || prev.from !== m.from || m.at - prev.at > 5 * 60 * 1000;
            const author = byUid.get(m.from) ?? { uid: m.from, displayName: "Thành viên cũ", email: "", photoURL: null };
            return (
              <div key={m.id}>
                {newDay && <div className="my-3 text-center text-xs text-slate-400">{dayFmt.format(m.at)}</div>}
                <div className={`flex items-end gap-2 ${mine ? "justify-end" : ""} ${startsGroup ? "mt-3" : ""}`}>
                  {!mine && <div className="w-8 shrink-0">{startsGroup && <PresenceAvatar user={author} online={online.has(m.from)} size={32} />}</div>}
                  <div className={`flex max-w-[75%] flex-col ${mine ? "items-end" : "items-start"}`}>
                    {startsGroup && (
                      <div className="mb-0.5 px-1 text-xs text-slate-500">
                        {mine ? "" : `${author.displayName} · `}
                        {timeFmt.format(m.at)}
                      </div>
                    )}
                    <Tooltip title={fullFmt.format(m.at)} placement={mine ? "left" : "right"}>
                      <div className={`whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${mine ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-900"}`}>{m.text}</div>
                    </Tooltip>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      <div className="border-t border-slate-200 p-3">
        {sendError && <div className="mb-2 text-xs text-red-600">{sendError}</div>}
        <div className="flex items-end gap-2">
          <TextField
            placeholder="Nhắn cho cả team…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends; Shift+Enter is a new line. Not while composing Vietnamese with an IME.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            multiline
            maxRows={4}
            fullWidth
            size="small"
            disabled={!connection}
            slotProps={{ htmlInput: { maxLength: MAX_MESSAGE_LENGTH } }}
          />
          <IconButton color="primary" onClick={() => void send()} disabled={!connection || !draft.trim() || sending} aria-label="Gửi">
            {sending ? <CircularProgress size={20} /> : <SendIcon />}
          </IconButton>
        </div>
      </div>
    </div>
  );
}
