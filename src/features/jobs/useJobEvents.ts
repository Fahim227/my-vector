"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { jobEventsUrl } from "@/lib/api/client";
import type { Job, JobEvent, JobEventType } from "@/lib/api/types";
import { isTerminalStatus } from "./useJob";

const EVENT_TYPES: JobEventType[] = [
  "progress",
  "completed",
  "failed",
  "canceled",
];
const HIDDEN_CLOSE_MS = 5 * 60 * 1000;
const MAX_CONSECUTIVE_ERRORS = 3;
const READY_STATE_CLOSED = 2;

interface EventsState {
  event: JobEvent | null;
  mode: "sse" | "polling";
  isTerminal: boolean;
}

/**
 * Follows a job over SSE (named events only) and falls back to polling. In
 * polling mode the caller drives `useJob(id, { pollMs: 2000 })` from `mode`.
 * Mount it with `key={jobId}` so the state resets per job.
 */
export function useJobEvents(jobId: string): EventsState {
  const queryClient = useQueryClient();
  const [state, setState] = useState<EventsState>(() => ({
    event: null,
    mode: "sse",
    isTerminal: isTerminalStatus(
      queryClient.getQueryData<Job>(["job", jobId])?.status,
    ),
  }));
  const cached = useQuery<Job>({
    queryKey: ["job", jobId],
    queryFn: skipToken,
  }).data;
  const cachedTerminal = isTerminalStatus(cached?.status);
  const closeStream = useRef<() => void>(() => {});

  useEffect(() => {
    const initial = queryClient.getQueryData<Job>(["job", jobId]);
    if (isTerminalStatus(initial?.status)) return;

    let es: EventSource | null = null;
    let latest: JobEvent | null = null;
    let consecutiveErrors = 0;
    let terminal = false;
    let polling = false;
    let closedByHidden = false;
    let hiddenTimer: ReturnType<typeof setTimeout> | null = null;

    const close = () => {
      es?.close();
      es = null;
    };
    closeStream.current = close;

    const goPolling = () => {
      close();
      polling = true;
      setState((s) => ({ ...s, mode: "polling" }));
    };

    const onEvent = (raw: Event) => {
      let ev: JobEvent;
      try {
        ev = JSON.parse((raw as MessageEvent<string>).data) as JobEvent;
      } catch {
        return;
      }
      const isTerm = ev.type !== "progress";
      if (latest && ev.seq <= latest.seq && !isTerm) return;
      if (latest && !isTerm && latest.status === ev.status) {
        ev = { ...ev, progress: Math.max(latest.progress, ev.progress) };
      }
      latest = ev;
      consecutiveErrors = 0;
      setState((s) => ({ ...s, event: ev }));
      if (isTerm) {
        terminal = true;
        close();
        setState((s) => ({ ...s, isTerminal: true }));
        void queryClient.invalidateQueries({ queryKey: ["job", jobId] });
        return;
      }
      queryClient.setQueryData<Job>(["job", jobId], (old) => {
        if (!old || isTerminalStatus(old.status)) return old;
        const sameStatus = old.status === ev.status;
        return {
          ...old,
          stage: ev.stage,
          progress: sameStatus
            ? Math.max(old.progress, ev.progress)
            : ev.progress,
          status:
            ev.status === "queued" || ev.status === "running"
              ? ev.status
              : old.status,
        };
      });
    };

    const onError = () => {
      if (!es) return;
      if (es.readyState === READY_STATE_CLOSED) {
        goPolling();
        return;
      }
      consecutiveErrors++;
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) goPolling();
    };

    const open = () => {
      const source = new EventSource(jobEventsUrl(jobId));
      EVENT_TYPES.forEach((t) => source.addEventListener(t, onEvent));
      source.onerror = onError;
      es = source;
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (es && !terminal && !hiddenTimer) {
          hiddenTimer = setTimeout(() => {
            hiddenTimer = null;
            close();
            closedByHidden = true;
          }, HIDDEN_CLOSE_MS);
        }
        return;
      }
      if (hiddenTimer) {
        clearTimeout(hiddenTimer);
        hiddenTimer = null;
      }
      if (closedByHidden && !terminal && !polling) {
        closedByHidden = false;
        void queryClient.invalidateQueries({ queryKey: ["job", jobId] });
        open();
      }
    };

    open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (hiddenTimer) clearTimeout(hiddenTimer);
      close();
      closeStream.current = () => {};
    };
  }, [jobId, queryClient]);

  // The job reached a terminal status by another route (cancel response, poll): stop the stream.
  useEffect(() => {
    if (cachedTerminal) closeStream.current();
  }, [cachedTerminal]);

  const polledEvent = useMemo<JobEvent | null>(() => {
    if (state.mode !== "polling" || !cached) return null;
    const type: JobEventType =
      cached.status === "succeeded"
        ? "completed"
        : cached.status === "failed"
          ? "failed"
          : cached.status === "canceled"
            ? "canceled"
            : "progress";
    const prev = state.event;
    const progress =
      prev && prev.status === cached.status
        ? Math.max(prev.progress, cached.progress)
        : cached.progress;
    return {
      seq: -1,
      type,
      status: cached.status,
      stage: cached.stage,
      progress,
      message: null,
      job_url: `/v1/jobs/${jobId}`,
    };
  }, [state.mode, state.event, cached, jobId]);

  return {
    event:
      state.mode === "polling" ? (polledEvent ?? state.event) : state.event,
    mode: state.mode,
    isTerminal: state.isTerminal || cachedTerminal,
  };
}
