"use client";

import { signInWithGoogleForIdToken } from "@/lib/firebase/client";

export type SignInResult = { status: "ok" } | { status: "not_allowed"; email: string | null } | { status: "cancelled" } | { status: "error"; message: string };

const CANCELLED_CODES = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"]);

/** Firebase project setup problems, shown so the cause is obvious during setup. */
const SETUP_HINTS: Record<string, string> = {
  "auth/configuration-not-found": "Firebase Authentication chưa được thiết lập: mở Authentication trong Firebase console và bấm Get started.",
  "auth/operation-not-allowed": "Nhà cung cấp Google đang tắt: bật trong Firebase console → Authentication → Sign-in method.",
  "auth/unauthorized-domain": "Thêm tên miền này trong Firebase console → Authentication → Settings → Authorized domains.",
  "auth/invalid-api-key": "Kiểm tra NEXT_PUBLIC_FIREBASE_API_KEY trong .env.local.",
};

export async function signIn(): Promise<SignInResult> {
  let idToken: string;
  try {
    idToken = await signInWithGoogleForIdToken();
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code && CANCELLED_CODES.has(code)) return { status: "cancelled" };
    if (code === "auth/popup-blocked") return { status: "error", message: "Cửa sổ đăng nhập bị chặn. Hãy cho phép popup cho trang này rồi thử lại." };
    console.error("Google sign-in failed", err);
    const hint = code ? SETUP_HINTS[code] : undefined;
    return { status: "error", message: `Đăng nhập Google thất bại${code ? ` (${code})` : ""}. ${hint ?? "Vui lòng thử lại."}` };
  }

  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (res.ok) return { status: "ok" };
  if (res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as { email?: string | null };
    return { status: "not_allowed", email: body.email ?? null };
  }
  const { error } = (await res.json().catch(() => ({}))) as { error?: string };
  const hint = (error && SESSION_HINTS[error]) ?? "Vui lòng thử lại.";
  return { status: "error", message: `Không thể bắt đầu phiên đăng nhập (${error ?? `HTTP ${res.status}`}). ${hint}` };
}

/** What each `/api/auth/session` failure means; details are in the server log. */
const SESSION_HINTS: Record<string, string> = {
  server_config: "Thông tin Firebase Admin trên server (FIREBASE_ADMIN_*) bị thiếu hoặc không hợp lệ.",
  invalid_token: "Server từ chối lần đăng nhập Google. Kiểm tra project Firebase trên server có khớp với NEXT_PUBLIC_FIREBASE_PROJECT_ID không.",
  stale_sign_in: "Đăng nhập mất quá nhiều thời gian. Vui lòng thử lại.",
  session_failed: "Server không kết nối được Firestore hoặc không tạo được phiên. Kiểm tra log của server.",
};

export async function signOutSession(): Promise<void> {
  await fetch("/api/auth/session", { method: "DELETE" });
}
