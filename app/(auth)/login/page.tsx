"use client";

import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PLATFORMS, PlatformIcon } from "@/components/PlatformIcon";
import { signIn } from "@/lib/auth/client";
import { safeNextPath } from "@/lib/auth/config";

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const FEATURES = [
  "Tải lên từ máy tính hoặc nhập từ Google Drive",
  "Viết một chú thích chung, hoặc chú thích riêng cho từng nền tảng",
  "Đăng ngay hoặc lên lịch, rồi theo dõi mọi link bài đăng",
];

function SignInButton() {
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get("next"));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onClick = async () => {
    setLoading(true);
    setError(null);
    const result = await signIn();
    switch (result.status) {
      case "ok":
        router.replace(next);
        router.refresh();
        return; // keep the spinner until navigation finishes
      case "not_allowed":
        router.replace(`/pending?email=${encodeURIComponent(result.email ?? "")}`);
        return;
      case "error":
        setError(result.message);
        break;
    }
    setLoading(false);
  };

  return (
    <>
      {error && (
        <Alert severity="error" className="!mb-4">
          {error}
        </Alert>
      )}
      <GoogleButton loading={loading} onClick={onClick} />
    </>
  );
}

function GoogleButton({ loading = false, disabled = false, onClick }: { loading?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <Button
      fullWidth
      size="large"
      variant="outlined"
      color="inherit"
      onClick={onClick}
      disabled={loading || disabled}
      startIcon={loading ? <CircularProgress size={18} /> : <GoogleG />}
      className="!border-slate-300 !py-2.5"
    >
      {loading ? "Đang đăng nhập…" : "Đăng nhập bằng Google"}
    </Button>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-indigo-600/40 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-pink-600/30 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-pink-500 font-black">GU</span>
          <span className="text-lg font-bold">GU Team · Video Studio</span>
        </div>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">Một thư viện. Mọi nền tảng.</h2>
          <ul className="mt-6 space-y-3 text-slate-300">
            {FEATURES.map((f) => (
              <li key={f} className="flex gap-2">
                <CheckCircleOutlineIcon fontSize="small" className="mt-0.5 text-indigo-400" />
                {f}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex gap-3">
            {PLATFORMS.map((p) => (
              <span key={p} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white">
                <PlatformIcon platform={p} />
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <Paper variant="outlined" className="w-full max-w-sm !rounded-2xl p-8">
          <Typography variant="h5" component="h1">
            Đăng nhập
          </Typography>
          <Typography variant="body2" color="text.secondary" className="mb-6 mt-1">
            Dùng tài khoản Google của team. Chỉ những người có trong danh sách được phép mới vào được.
          </Typography>
          <Suspense fallback={<GoogleButton disabled />}>
            <SignInButton />
          </Suspense>
          <Typography variant="caption" color="text.secondary" component="p" className="mt-6 text-center">
            Chỉ các email đã được quản trị viên thêm vào danh sách được phép mới truy cập được.
          </Typography>
        </Paper>
      </div>
    </div>
  );
}
