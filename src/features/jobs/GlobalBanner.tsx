"use client";

import { Banner } from "@/ui";
import { formatDuration } from "@/lib/format";
import { useBanner } from "./BannerProvider";

export function GlobalBanner() {
  const { banner, now, dismiss } = useBanner();
  if (!banner) return null;
  const left =
    banner.untilMs !== undefined
      ? Math.max(0, (banner.untilMs - now) / 1000)
      : undefined;
  // Announce only when the minute value changes.
  const announce =
    left !== undefined ? `Try again in ${Math.ceil(left / 60)} min` : undefined;
  return (
    <Banner
      model={banner}
      countdownText={left !== undefined ? formatDuration(left) : undefined}
      announceText={announce}
      onDismiss={dismiss}
    />
  );
}
