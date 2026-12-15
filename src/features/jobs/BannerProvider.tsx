"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { ApiProblem } from "@/lib/api/problem";
import {
  problemToBanner,
  type BannerContext,
  type BannerModel,
} from "./problemMessages";

interface BannerState {
  banner: BannerModel | null;
  /** Epoch ms, ticked once a second while a countdown banner is visible. */
  now: number;
  show: (p: ApiProblem, ctx?: BannerContext) => void;
  dismiss: () => void;
  primaryBlockedUntil: number | null;
}

const Ctx = createContext<BannerState | null>(null);

export function BannerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [entry, setEntry] = useState<{
    model: BannerModel;
    path: string;
  } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // A banner belongs to the route it was raised on.
  const banner = entry && entry.path === pathname ? entry.model : null;

  const show = useCallback(
    (p: ApiProblem, ctx?: BannerContext) => {
      if (p.code === "validation_error" && p.errors) console.error(p.errors);
      const model = problemToBanner(p, ctx);
      if (!model) return;
      setNow(Date.now());
      setEntry({ model, path: pathname });
    },
    [pathname],
  );
  const dismiss = useCallback(() => setEntry(null), []);

  const untilMs = banner?.untilMs;
  useEffect(() => {
    if (untilMs === undefined) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const end = setTimeout(
      () => setEntry(null),
      Math.max(0, untilMs - Date.now()),
    );
    return () => {
      clearInterval(tick);
      clearTimeout(end);
    };
  }, [untilMs]);

  const value = useMemo<BannerState>(
    () => ({
      banner,
      now,
      show,
      dismiss,
      primaryBlockedUntil:
        banner?.blocksPrimary && banner.untilMs ? banner.untilMs : null,
    }),
    [banner, now, show, dismiss],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBanner(): BannerState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useBanner must be used inside BannerProvider");
  return v;
}
