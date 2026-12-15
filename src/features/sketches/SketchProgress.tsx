import { Button } from "@/ui";
import { ProgressHeader, sketchStylesReady, stageLabel } from "@/features/jobs";
import type { Job, JobEvent } from "@/lib/api/types";
import styles from "./Sketches.module.css";

export function SketchProgress({
  job,
  event,
  total,
  polling,
  onCancel,
  cancelPending,
}: {
  job: Job;
  event: JobEvent | null;
  total: 1 | 2 | 3;
  polling: boolean;
  onCancel: () => void;
  cancelPending: boolean;
}) {
  const stage = event?.stage ?? job.stage;
  const percent = Math.max(job.progress, event?.progress ?? 0);
  const label = stageLabel(
    { type: job.type, status: job.status, stage },
    event?.message ?? null,
  );
  return (
    <>
      <ProgressHeader
        label={label}
        sublabel={`Usually under a minute${polling ? " · checking every 2 s" : ""}`}
        percent={percent}
        ariaLabel="Sketch progress"
      />
      {stage === "generating" ? (
        <span className="small muted">
          {sketchStylesReady(percent, total)} of {total} styles ready
        </span>
      ) : null}
      <div className={styles.cancelRow}>
        <Button
          variant="secondary"
          size="sm"
          icon="close"
          onClick={onCancel}
          disabled={cancelPending}
        >
          Cancel
        </Button>
      </div>
    </>
  );
}
