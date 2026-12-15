"use client";

import { useQuery } from "@tanstack/react-query";
import { getJob } from "@/lib/api/client";
import { isApiProblem, type ApiProblem } from "@/lib/api/problem";
import type { Job } from "@/lib/api/types";

const TERMINAL = ["succeeded", "failed", "canceled"];

export function isTerminalStatus(status: string | undefined): boolean {
  return !!status && TERMINAL.includes(status);
}

/**
 * `pollMs: false` (default) fetches once. A number polls at that interval until
 * the job is terminal. After a 429 the next poll waits `Retry-After` seconds.
 */
export function useJob(id: string, opts: { pollMs?: number | false } = {}) {
  const pollMs = opts.pollMs ?? false;
  return useQuery<Job, ApiProblem>({
    queryKey: ["job", id],
    queryFn: () => getJob(id),
    refetchInterval: (query) => {
      if (pollMs === false) return false;
      if (isTerminalStatus(query.state.data?.status)) return false;
      const err = query.state.error;
      if (isApiProblem(err)) {
        if (err.code === "not_found") return false;
        if (err.code === "rate_limited" && err.retryAfter !== undefined) {
          return err.retryAfter * 1000;
        }
      }
      return pollMs;
    },
  });
}
