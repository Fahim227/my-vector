import { Button } from "./Button";
import { Icon } from "./Icon";
import styles from "./Banner.module.css";

export interface BannerModel {
  tone: "warn" | "danger" | "info";
  title: string;
  text: string;
  untilMs?: number;
  action?: { label: string; onClick: () => void };
  requestId?: string;
  blocksPrimary: boolean;
}

export function Banner({
  model,
  countdownText,
  announceText,
  onDismiss,
}: {
  model: BannerModel;
  countdownText?: string;
  announceText?: string;
  onDismiss: () => void;
}) {
  const icon =
    model.tone === "warn"
      ? "schedule"
      : model.tone === "info"
        ? "info"
        : "error";
  return (
    <div
      className={`${styles.banner} ${styles[model.tone]}`}
      role={model.tone === "danger" ? "alert" : "status"}
    >
      <Icon name={icon} />
      <div className={styles.body}>
        <span className={styles.title}>{model.title}</span>
        <span>
          {model.text}
          {countdownText ? (
            <>
              {" "}
              Try again in <b>{countdownText}</b>.
            </>
          ) : null}
        </span>
        {announceText ? (
          <span className="sr" aria-live="polite">
            {announceText}
          </span>
        ) : null}
        {model.action || model.requestId ? (
          <span className="row">
            {model.action ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={model.action.onClick}
              >
                {model.action.label}
              </Button>
            ) : null}
            {model.requestId ? (
              <span className="small muted">Request id {model.requestId}</span>
            ) : null}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        className={styles.close}
        aria-label="Dismiss"
        onClick={onDismiss}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
