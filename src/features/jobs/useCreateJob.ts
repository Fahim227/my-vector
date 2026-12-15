"use client";

import { useCallback, useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, usePathname } from "next/navigation";
import type { ApiResult, RateLimitInfo } from "@/lib/api/client";
import { newIdempotencyKey, withIdempotencyRetry } from "@/lib/api/idempotency";
import { isApiProblem } from "@/lib/api/problem";
import type { Job } from "@/lib/api/types";
import { useBanner } from "./BannerProvider";
import { useFlow } from "./FlowProvider";

interface Options<B> {
  create: (body: B, key: string) => Promise<ApiResult<Job>>;
  onCreated: (job: Job, body: B, rateLimit: RateLimitInfo) => void;
  /** A 404 on create (the upload or option expired). Without it a banner is shown. */
  onNotFound?: () => void;
  /** Overrides the banner action "Use a flat sketch instead". */
  switchToFlat?: () => void;
}

/**
 * Shared create-job logic: one Idempotency-Key per user action, kept across a
 * network failure so the banner's Retry reuses it, one silent retry on an
 * idempotency conflict, clicks while pending ignored, problems to the banner.
 */
export function useCreateJob<B>(options: Options<B>) {
  const banner = useBanner();
  const flow = useFlow();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const keyRef = useRef<string | null>(null);
  const inFlight = useRef(false);
  const latest = useRef({ options, banner, flow, router, pathname });
  const startRef = useRef<
    (body: B, o?: { reuseKey?: boolean }) => Promise<Job | null>
  >(async () => null);
  useEffect(() => {
    latest.current = { options, banner, flow, router, pathname };
  });

  const mutation = useMutation({
    mutationFn: ({ body, key }: { body: B; key: string }) =>
      withIdempotencyRetry((k) => latest.current.options.create(body, k), key),
  });
  const { mutateAsync } = mutation;

  const start = useCallback(
    async (body: B, o: { reuseKey?: boolean } = {}): Promise<Job | null> => {
      if (inFlight.current) return null;
      inFlight.current = true;
      const key =
        o.reuseKey && keyRef.current ? keyRef.current : newIdempotencyKey();
      keyRef.current = key;
      try {
        const res = await mutateAsync({ body, key });
        keyRef.current = null;
        latest.current.options.onCreated(res.data, body, res.rateLimit);
        return res.data;
      } catch (e) {
        if (!isApiProblem(e)) throw e;
        if (e.code !== "network") keyRef.current = null;
        const cur = latest.current;
        if (e.code === "not_found" && cur.options.onNotFound) {
          cur.options.onNotFound();
          return null;
        }
        if (e.code === "ai_disabled") {
          void queryClient.invalidateQueries({ queryKey: ["config"] });
        }
        cur.banner.show(e, {
          retry: () => void startRef.current(body, { reuseKey: true }),
          switchToFlat: () => {
            if (cur.options.switchToFlat) {
              cur.options.switchToFlat();
            } else {
              cur.flow.setMode("flat_sketch");
              if (cur.pathname !== "/") cur.router.push("/");
            }
            cur.banner.dismiss();
          },
        });
        return null;
      } finally {
        inFlight.current = false;
      }
    },
    [mutateAsync, queryClient],
  );
  useEffect(() => {
    startRef.current = start;
  }, [start]);

  return { start, isPending: mutation.isPending };
}
