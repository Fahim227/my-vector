"use client";

import { useEffect, useRef } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryKey,
} from "@tanstack/react-query";
import { listJobs } from "@/lib/api/client";
import type { ApiProblem } from "@/lib/api/problem";
import type { JobList, JobStatus, JobType } from "@/lib/api/types";

export type HistoryStatus = "succeeded" | "failed" | "canceled";

const POLL_MS = 5000;
const ACTIVE: JobStatus[] = ["queued", "running"];
const FINISHED: HistoryStatus[] = ["succeeded", "failed", "canceled"];
const HISTORY_KEY = ["jobs", "history"];

/** Queued and running jobs, polled only while there are any. */
export function useActiveJobs(type?: JobType) {
  const queryClient = useQueryClient();
  const query = useQuery<JobList, ApiProblem>({
    queryKey: ["jobs", "active", type ?? "all"],
    queryFn: () => listJobs({ status: ACTIVE, type, limit: 100 }),
    refetchInterval: ({ state }) => {
      if (!state.data?.items.length) return false;
      const err = state.error;
      if (err?.code === "rate_limited" && err.retryAfter !== undefined) {
        return Math.max(POLL_MS, err.retryAfter * 1000);
      }
      return POLL_MS;
    },
  });

  // A job that left the active list has ended, so it belongs in the history now.
  const { data } = query;
  const previous = useRef<{ type?: JobType; ids: string[] } | null>(null);
  useEffect(() => {
    if (!data) return;
    const ids = data.items.map((j) => j.id);
    const prev = previous.current;
    previous.current = { type, ids };
    if (prev && prev.type === type && prev.ids.some((id) => !ids.includes(id)))
      void queryClient.invalidateQueries({ queryKey: HISTORY_KEY });
  }, [data, type, queryClient]);

  return query;
}

/** Finished, failed and canceled jobs, 20 per page. */
export function useJobHistory({
  status,
  type,
}: {
  status?: HistoryStatus;
  type?: JobType;
}) {
  const queryClient = useQueryClient();
  const statusKey = status ?? "all";
  const typeKey = type ?? "all";
  const query = useInfiniteQuery<
    JobList,
    ApiProblem,
    InfiniteData<JobList, string | null>,
    QueryKey,
    string | null
  >({
    queryKey: [...HISTORY_KEY, { status: statusKey, type: typeKey }],
    queryFn: ({ pageParam }) =>
      listJobs({
        status: status ? [status] : FINISHED,
        type,
        limit: 20,
        cursor: pageParam ?? undefined,
      }),
    initialPageParam: null,
    getNextPageParam: (last) => last.next_cursor,
  });

  // Start again from the first page. Only when pages are loaded, so it can't loop.
  const badCursor = query.error?.code === "invalid_cursor" && !!query.data;
  useEffect(() => {
    if (!badCursor) return;
    void queryClient.resetQueries({
      queryKey: [...HISTORY_KEY, { status: statusKey, type: typeKey }],
      exact: true,
    });
  }, [badCursor, statusKey, typeKey, queryClient]);

  return query;
}
