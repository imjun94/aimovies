import { Suspense, type ReactNode } from "react";
import { SessionProvider } from "@/components/auth/SessionProvider";
import { AppShell } from "@/components/AppShell";
import { ToastProvider } from "@/components/providers/ToastProvider";
import { requireUser } from "@/lib/auth/session";

/** Verifies the session (signature, revocation, allowlist) before anything in the app renders. */
async function AuthGate({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <SessionProvider user={user}>
      <ToastProvider>
        <AppShell>{children}</AppShell>
      </ToastProvider>
    </SessionProvider>
  );
}

function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-indigo-200 border-t-indigo-600" aria-label="Đang tải" />
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <AuthGate>{children}</AuthGate>
    </Suspense>
  );
}
