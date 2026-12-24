import { Button, CatIcon } from "@/ui";
import type { Job } from "@/lib/api/types";
import {
  JOB_ERROR_ACTION_LABELS,
  jobErrorCopy,
  type JobErrorAction,
} from "./jobErrors";
import styles from "./Jobs.module.css";

function Shell({
  icon,
  color,
  title,
  text,
  children,
  details,
}: {
  icon: string;
  color: string;
  title: string;
  text: string;
  children: React.ReactNode;
  details?: string;
}) {
  return (
    <section className={styles.endstate}>
      <CatIcon icon={icon} color={color} size={64} />
      <h1 className="h1">{title}</h1>
      <p className="lead" style={{ margin: 0 }}>
        {text}
      </p>
      <div className={styles.actions}>{children}</div>
      {details ? (
        <details className={styles.details}>
          <summary>Details</summary>
          <pre>{details}</pre>
        </details>
      ) : null}
    </section>
  );
}

export function FailedView({
  kind,
  job,
  onAction,
}: {
  kind: "sketch" | "vector";
  job: Job;
  onAction: (a: JobErrorAction) => void;
}) {
  const copy = jobErrorCopy(job.error?.code);
  return (
    <Shell
      icon="error"
      color="var(--danger)"
      title={
        kind === "sketch" ? "We couldn't draw sketches" : "Conversion failed"
      }
      text={copy.message}
      details={`job ${job.id}\nerror.code: ${job.error?.code ?? ""}\nerror.detail: ${job.error?.detail ?? ""}\nerror.stage: ${job.error?.stage ?? ""}`}
    >
      {copy.actions.map((a) => {
        const meta = JOB_ERROR_ACTION_LABELS[a];
        const secondary = a === "retry" || a === "retrySvgOnly";
        return (
          <Button
            key={a}
            variant={secondary ? "secondary" : "primary"}
            icon={meta.icon}
            onClick={() => onAction(a)}
          >
            {meta.label}
          </Button>
        );
      })}
    </Shell>
  );
}

export function CanceledView({
  kind,
  canRetry,
  onRetry,
  onStartOver,
}: {
  kind: "sketch" | "vector";
  canRetry: boolean;
  onRetry: () => void;
  onStartOver: () => void;
}) {
  return (
    <Shell
      icon="block"
      color="var(--ink-faint)"
      title={kind === "sketch" ? "Sketches canceled" : "Conversion canceled"}
      text="Nothing was kept from this run."
    >
      {canRetry ? (
        <Button variant="secondary" icon="refresh" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
      <Button
        variant="primary"
        icon="add_photo_alternate"
        onClick={onStartOver}
      >
        Start over
      </Button>
    </Shell>
  );
}

export function ExpiredView({ onStartOver }: { onStartOver: () => void }) {
  return (
    <Shell
      icon="hourglass_disabled"
      color="var(--ink-faint)"
      title="This result has expired or doesn't exist"
      text="Results are kept for 24 hours. Start again with your image."
    >
      <Button
        variant="primary"
        icon="add_photo_alternate"
        onClick={onStartOver}
      >
        Start over
      </Button>
    </Shell>
  );
}
