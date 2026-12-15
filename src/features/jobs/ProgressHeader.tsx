import { Icon, ProgressBar } from "@/ui";
import styles from "./Jobs.module.css";

/** The stage label is announced through a separate live region that changes only with the label. */
export function ProgressHeader({
  label,
  sublabel,
  percent,
  ariaLabel,
}: {
  label: string;
  sublabel: string;
  percent: number;
  ariaLabel: string;
}) {
  return (
    <>
      <div className={styles.head}>
        <Icon name="progress_activity" spin />
        <div className={styles.labels}>
          <span className={styles.label} aria-live="off">
            {label}
          </span>
          <span className="small muted">{sublabel}</span>
        </div>
        <span className={styles.pct}>{percent}%</span>
      </div>
      <ProgressBar value={percent} label={ariaLabel} />
      <span className="sr" aria-live="polite">
        {label}
      </span>
    </>
  );
}
