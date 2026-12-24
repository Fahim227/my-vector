import type { Job } from "@/lib/api/types";

export const VECTOR_STAGES = [
  "preparing",
  "loading_source",
  "starting_vectorizer",
  "ink",
  "centre_lines",
  "stitching",
  "curves",
  "writing",
  "exporting",
  "saving_files",
] as const;

const STAGE_COPY: Record<string, string> = {
  preparing: "Preparing your image",
  loading_source: "Loading your image",
  starting_vectorizer: "Starting the vectoriser",
  ink: "Finding the ink",
  centre_lines: "Tracing centre lines",
  stitching: "Measuring weights, stitching and details",
  curves: "Fitting smooth curves",
  writing: "Writing the layered SVG",
  exporting: "Making PDF, EPS, PNG and ZIP",
  saving_files: "Saving your files",
  generating: "Drawing flat sketches",
  done: "Done",
};

/** Short names for the checklist rows. */
export function stageCopy(stage: string): string {
  return STAGE_COPY[stage] ?? stage;
}

export function stageLabel(
  job: Pick<Job, "type" | "status" | "stage">,
  message: string | null,
): string {
  if (job.status === "queued" || !job.stage)
    return "Waiting for a free worker…";
  return STAGE_COPY[job.stage] ?? message ?? job.stage;
}

const SKETCH_STEPS: Record<1 | 2 | 3, number[]> = {
  1: [10, 90],
  2: [10, 50, 90],
  3: [10, 36, 62, 88],
};

/** How many styles are ready, from the progress value. */
export function sketchStylesReady(progress: number, total: 1 | 2 | 3): number {
  const steps = SKETCH_STEPS[total];
  const idx = steps.findIndex((v) => v >= progress);
  const ready =
    idx === -1
      ? total
      : steps.indexOf(progress) === -1
        ? Math.max(0, idx - 1)
        : idx;
  return Math.max(0, Math.min(total, ready));
}

/** The total is not in the job body; guess it from a progress value (OQ 4). */
export function inferSketchTotal(progress: number): 1 | 2 | 3 {
  if (progress === 50) return 2;
  return 3;
}
