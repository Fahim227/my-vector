import { Icon } from "@/ui";
import { VECTOR_STAGES, stageCopy } from "@/features/jobs";
import styles from "./Vectors.module.css";

export function StageChecklist({
  currentStage,
  queued,
}: {
  currentStage: string | null;
  queued: boolean;
}) {
  const idx =
    queued || !currentStage
      ? -1
      : VECTOR_STAGES.findIndex((s) => s === currentStage);
  return (
    <ul className={styles.checklist} aria-label="Stages">
      {VECTOR_STAGES.map((stage, i) => {
        const state = i < idx ? "done" : i === idx ? "cur" : "";
        return (
          <li key={stage} className={state}>
            <Icon
              name={
                state === "done"
                  ? "check_circle"
                  : state === "cur"
                    ? "progress_activity"
                    : "radio_button_unchecked"
              }
              spin={state === "cur"}
            />
            {stageCopy(stage)}
          </li>
        );
      })}
    </ul>
  );
}
