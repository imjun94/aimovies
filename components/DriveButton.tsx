"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import Button, { type ButtonProps } from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useNotify } from "@/components/providers/ToastProvider";
import { useSWRConfig } from "swr";
import { driveConnectUrl, useIntegrations } from "@/lib/client/api";

type Outcome = "linked" | "denied" | "failed";
type Message = { text: string; severity: "success" | "warning" | "error" };

/** Query parameter the link flow returns with → messages and the data to refresh. */
const OUTCOMES: Record<string, { refresh: string; messages: Record<Outcome, Message> }> = {
  drive: {
    refresh: "/api/integrations",
    messages: {
      linked: { text: "Đã liên kết Google Drive. Bạn có thể chọn file mà không cần đăng nhập lại.", severity: "success" },
      denied: { text: "Chưa liên kết được Google Drive: quyền truy cập Drive chưa được cấp.", severity: "warning" },
      failed: { text: "Liên kết Google Drive thất bại. Vui lòng thử lại.", severity: "error" },
    },
  },
  "drive-archive": {
    refresh: "/api/archive",
    messages: {
      linked: { text: "Đã liên kết Kho Drive của team. Thư mục và sheet nhật ký đã sẵn sàng.", severity: "success" },
      denied: { text: "Chưa liên kết được Kho Drive: quyền truy cập Drive chưa được cấp.", severity: "warning" },
      failed: { text: "Liên kết Kho Drive thất bại. Vui lòng thử lại.", severity: "error" },
    },
  },
};

/**
 * Shows the result of a Drive link flow once (Google sends the user back with ?drive=<outcome>
 * or ?drive-archive=<outcome>) and removes the parameter from the address bar.
 */
export function useDriveLinkOutcome() {
  const notify = useNotify();
  const router = useRouter();
  const pathname = usePathname();
  const { mutate } = useSWRConfig();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const param = Object.keys(OUTCOMES).find((p) => params.has(p));
    if (!param) return;
    const message = OUTCOMES[param].messages[params.get(param) as Outcome];
    if (message) notify(message.text, message.severity);
    void mutate(OUTCOMES[param].refresh);
    params.delete(param);
    router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
  }, [mutate, notify, pathname, router]);
}

/**
 * "Choose from Google Drive" when the user's Drive is linked; otherwise "Link Google Drive",
 * which runs the one-time link flow and comes back to `returnTo`.
 */
export function DriveButton({ label, onPick, returnTo, ...buttonProps }: { label: string; onPick: () => void; returnTo: string } & Omit<ButtonProps, "onClick" | "href">) {
  const { data } = useIntegrations();

  if (!data) {
    return (
      <Button variant="outlined" startIcon={<AddToDriveIcon />} disabled {...buttonProps}>
        {label}
      </Button>
    );
  }
  if (!data.googleDriveAvailable) {
    return (
      <Tooltip title="Google Drive chưa được cấu hình trên server (GOOGLE_OAUTH_CLIENT_ID / _SECRET, TOKEN_ENCRYPTION_KEY).">
        <span>
          <Button variant="outlined" startIcon={<AddToDriveIcon />} disabled {...buttonProps}>
            {label}
          </Button>
        </span>
      </Tooltip>
    );
  }
  if (!data.googleDrive) {
    return (
      <Tooltip title="Liên kết Google Drive một lần; sau đó mở file không cần đăng nhập lại.">
        <Button variant="outlined" startIcon={<AddToDriveIcon />} href={driveConnectUrl(returnTo)} {...buttonProps}>
          Liên kết Google Drive
        </Button>
      </Tooltip>
    );
  }
  return (
    <Button variant="outlined" startIcon={<AddToDriveIcon />} onClick={onPick} {...buttonProps}>
      {label}
    </Button>
  );
}
