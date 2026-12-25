"use client";

import { useEffect, useRef } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryKey,
} from "@tanstack/react-query";
import {
  listAdminJobs,
  listAdminJobsWithServerKey,
  listJobs,
} from "@/lib/api/client";
import type { ApiProblem } from "@/lib/api/problem";
import type {
  JobList,
  JobStatus,
  JobType,
  ListJobsParams,
} from "@/lib/api/types";

export type HistoryStatus = "succeeded" | "failed" | "canceled";

const POLL_MS = 5000;
const ACTIVE: JobStatus[] = ["queued", "running"];
const FINISHED: HistoryStatus[] = ["succeeded", "failed", "canceled"];

/** A typed key, or null to use the ADMIN_API_KEY of the web server. */
export type AdminKey = string | null;

/**
 * With an admin key the lists cover every job on the server, otherwise this
 * browser's. Query keys hold only the scope, never the key itself, and admin
 * results are dropped from the cache as soon as the list is closed.
 */
function source(adminKey: AdminKey | undefined) {
  return adminKey === undefined
    ? { scope: "mine", list: listJobs, cache: {} }
    : {
        scope: adminKey === null ? "all-server-key" : "all",
        list: (p: ListJobsParams) =>
          adminKey === null
            ? listAdminJobsWithServerKey(p)
            : listAdminJobs(adminKey, p),
        cache: { gcTime: 0 },
      };
}

/** Queued and running jobs, polled only while there are any. */
export function useActiveJobs({
  type,
  adminKey,
}: {
  type?: JobType;
  adminKey?: AdminKey;
}) {
  const queryClient = useQueryClient();
  const { scope, list, cache } = source(adminKey);
  const query = useQuery<JobList, ApiProblem>({
    ...cache,
    queryKey: ["jobs", scope, "active", type ?? "all"],
    queryFn: () => list({ status: ACTIVE, type, limit: 100 }),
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
      void queryClient.invalidateQueries({
        queryKey: ["jobs", scope, "history"],
      });
  }, [data, type, scope, queryClient]);

  return query;
}

/** Finished, failed and canceled jobs, 20 per page. */
export function useJobHistory({
  status,
  type,
  adminKey,
}: {
  status?: HistoryStatus;
  type?: JobType;
  adminKey?: AdminKey;
}) {
  const queryClient = useQueryClient();
  const { scope, list, cache } = source(adminKey);
  const statusKey = status ?? "all";
  const typeKey = type ?? "all";
  const query = useInfiniteQuery<
    JobList,
    ApiProblem,
    InfiniteData<JobList, string | null>,
    QueryKey,
    string | null
  >({
    ...cache,
    queryKey: ["jobs", scope, "history", { status: statusKey, type: typeKey }],
    queryFn: ({ pageParam }) =>
      list({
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
      queryKey: [
        "jobs",
        scope,
        "history",
        { status: statusKey, type: typeKey },
      ],
      exact: true,
    });
  }, [badCursor, scope, statusKey, typeKey, queryClient]);

  return query;
}
