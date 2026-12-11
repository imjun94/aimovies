"use client";

import AddToDriveIcon from "@mui/icons-material/AddToDrive";
import Button, { type ButtonProps } from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useNotify } from "@/components/providers/ToastProvider";
import { driveConnectUrl, useIntegrations } from "@/lib/client/api";

const OUTCOME_MESSAGES = {
  linked: { text: "Google Drive linked. You can pick files without signing in again.", severity: "success" },
  denied: { text: "Google Drive wasn't linked: the Drive permission wasn't granted.", severity: "warning" },
  failed: { text: "Linking Google Drive failed. Please try again.", severity: "error" },
} as const;

/**
 * Shows the result of the Drive link flow once (Google sends the user back with ?drive=<outcome>)
 * and removes the parameter from the address bar.
 */
export function useDriveLinkOutcome() {
  const notify = useNotify();
  const router = useRouter();
  const pathname = usePathname();
  const { mutate } = useIntegrations();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("drive") as keyof typeof OUTCOME_MESSAGES | null;
    if (!outcome || !(outcome in OUTCOME_MESSAGES)) return;
    notify(OUTCOME_MESSAGES[outcome].text, OUTCOME_MESSAGES[outcome].severity);
    void mutate();
    params.delete("drive");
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
      <Tooltip title="Google Drive isn't configured on the server yet (GOOGLE_OAUTH_CLIENT_ID / _SECRET, TOKEN_ENCRYPTION_KEY).">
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
      <Tooltip title="Link your Google Drive once; after that, files open without signing in again.">
        <Button variant="outlined" startIcon={<AddToDriveIcon />} href={driveConnectUrl(returnTo)} {...buttonProps}>
          Link Google Drive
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
