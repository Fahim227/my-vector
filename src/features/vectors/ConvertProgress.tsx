import { Button } from "@/ui";
import { ProgressHeader, stageLabel } from "@/features/jobs";
import type { Job, JobEvent } from "@/lib/api/types";
import { StageChecklist } from "./StageChecklist";
import styles from "./Vectors.module.css";

export function ConvertProgress({
  job,
  event,
  polling,
  onCancel,
  cancelPending,
}: {
  job: Job;
  event: JobEvent | null;
  polling: boolean;
  onCancel?: () => void;
  cancelPending?: boolean;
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
        sublabel={`Usually 10–40 seconds${polling ? " · checking every 2 s" : ""}`}
        percent={percent}
        ariaLabel="Conversion progress"
      />
      <StageChecklist currentStage={stage} queued={job.status === "queued"} />
      {onCancel ? (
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
      ) : null}
    </>
  );
}
