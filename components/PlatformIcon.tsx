"use client";

import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import YouTubeIcon from "@mui/icons-material/YouTube";
import SvgIcon, { type SvgIconProps } from "@mui/material/SvgIcon";
import type { ComponentType } from "react";
import type { Platform } from "@/lib/types";
import { PLATFORM_LABELS } from "@/lib/status";

function TikTokIcon(props: SvgIconProps) {
  return (
    <SvgIcon {...props} viewBox="0 0 24 24">
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" />
    </SvgIcon>
  );
}

export { PLATFORMS } from "@/lib/types";

export const platformMeta: Record<Platform, { label: string; color: string; Icon: ComponentType<SvgIconProps> }> = {
  tiktok: { label: PLATFORM_LABELS.tiktok, color: "#111827", Icon: TikTokIcon },
  instagram: { label: PLATFORM_LABELS.instagram, color: "#e1306c", Icon: InstagramIcon },
  youtube: { label: PLATFORM_LABELS.youtube, color: "#ff0000", Icon: YouTubeIcon },
  facebook: { label: PLATFORM_LABELS.facebook, color: "#1877f2", Icon: FacebookIcon },
};

export function PlatformIcon({ platform, ...props }: { platform: Platform } & SvgIconProps) {
  const { Icon, color } = platformMeta[platform];
  return <Icon {...props} sx={{ color, ...props.sx }} />;
}
