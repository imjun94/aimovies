"use client";

import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { signOutSession } from "@/lib/auth/client";

function SignedInAs() {
  const email = useSearchParams().get("email");
  return email ? (
    <>
      Bạn đã đăng nhập bằng <b>{email}</b>, nhưng email này
    </>
  ) : (
    <>Tài khoản Google của bạn</>
  );
}

export default function AccessPendingPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  // Clears any session cookie left over from before the email was removed from the allowlist.
  const switchAccount = async () => {
    setBusy(true);
    await signOutSession();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Paper variant="outlined" className="w-full max-w-md !rounded-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <HourglassTopIcon />
        </div>
        <Typography variant="h6" component="h1">
          Đang chờ cấp quyền
        </Typography>
        <Typography variant="body2" color="text.secondary" className="mt-2">
          <Suspense fallback={<>Tài khoản Google của bạn</>}>
            <SignedInAs />
          </Suspense>{" "}
          chưa có trong danh sách được phép của team. Hãy nhờ quản trị viên thêm vào, rồi đăng nhập lại.
        </Typography>
        <Button onClick={switchAccount} disabled={busy} variant="outlined" className="!mt-6">
          Dùng tài khoản khác
        </Button>
      </Paper>
    </div>
  );
}
