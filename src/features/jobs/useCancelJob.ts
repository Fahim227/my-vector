"use client";

import { useCallback, useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelJob } from "@/lib/api/client";
import { isApiProblem } from "@/lib/api/problem";
import type { Job } from "@/lib/api/types";
import { useBanner } from "./BannerProvider";

const SKETCH_CONFIRM =
  "Cancel these sketches? The AI budget for this request is still used.";

export function useCancelJob(jobId: string) {
  const queryClient = useQueryClient();
  const banner = useBanner();
  const inFlight = useRef(false);
  const cancelRef = useRef<() => Promise<void>>(async () => {});
  const mutation = useMutation({
    mutationFn: () => cancelJob(jobId),
    onSuccess: (job) => queryClient.setQueryData(["job", jobId], job),
  });
  const { mutateAsync } = mutation;

  const cancel = useCallback(async () => {
    if (inFlight.current) return;
    const job = queryClient.getQueryData<Job>(["job", jobId]);
    if (
      job?.type === "sketch" &&
      job.status === "running" &&
      !window.confirm(SKETCH_CONFIRM)
    ) {
      return;
    }
    inFlight.current = true;
    try {
      await mutateAsync();
    } catch (e) {
      if (!isApiProblem(e)) throw e;
      if (e.code === "invalid_state") {
        // The job finished meanwhile: show its real end state.
        await queryClient.invalidateQueries({ queryKey: ["job", jobId] });
      } else {
        banner.show(e, { retry: () => void cancelRef.current() });
      }
    } finally {
      inFlight.current = false;
    }
  }, [jobId, mutateAsync, queryClient, banner]);

  useEffect(() => {
    cancelRef.current = cancel;
  }, [cancel]);

  return { cancel, isPending: mutation.isPending };
}
