"use client";

import { useRef } from "react";
import { useCreateJob, useFlow } from "@/features/jobs";
import { createVectorJob } from "@/lib/api/client";
import type { Job, SketchStyle, VectorJobCreate } from "@/lib/api/types";

export interface VectorJobMeta {
  sketchJobId?: string;
  style?: SketchStyle;
  sourceImageUrl?: string;
}

export function useCreateVectorJob(opts: {
  onCreated: (job: Job) => void;
  onNotFound?: () => void;
}) {
  const flow = useFlow();
  const meta = useRef<VectorJobMeta>({});
  const { start, isPending } = useCreateJob<VectorJobCreate>({
    create: createVectorJob,
    onCreated: (job, body) => {
      flow.recordOrigin(job.id, {
        kind: "vector",
        source: body.source,
        options: body.options,
        ...meta.current,
      });
      opts.onCreated(job);
    },
    onNotFound: opts.onNotFound,
  });
  return {
    start: (body: VectorJobCreate, m: VectorJobMeta = {}) => {
      meta.current = m;
      return start(body);
    },
    isPending,
  };
}
