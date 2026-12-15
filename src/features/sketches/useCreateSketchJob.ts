"use client";

import { useCreateJob, useFlow } from "@/features/jobs";
import { createSketchJob } from "@/lib/api/client";
import type { Job, SketchJobCreate } from "@/lib/api/types";

export function useCreateSketchJob(opts: {
  onCreated: (job: Job) => void;
  onNotFound?: () => void;
  switchToFlat?: () => void;
}) {
  const flow = useFlow();
  const { start, isPending } = useCreateJob<SketchJobCreate>({
    create: createSketchJob,
    onCreated: (job, body, rateLimit) => {
      flow.recordOrigin(job.id, {
        kind: "sketch",
        uploadId: body.upload_id,
        garmentType: body.garment_type,
        styles: body.styles,
      });
      if (rateLimit.remaining !== null)
        flow.setRemainingToday(rateLimit.remaining);
      opts.onCreated(job);
    },
    onNotFound: opts.onNotFound,
    switchToFlat: opts.switchToFlat,
  });
  return { start, isPending, remainingToday: flow.remainingToday };
}
