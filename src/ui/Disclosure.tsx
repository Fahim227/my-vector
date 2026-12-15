import type { ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./Disclosure.module.css";

export function Disclosure({
  open,
  onToggle,
  summary,
  children,
  className,
}: {
  open: boolean;
  onToggle: (open: boolean) => void;
  summary: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details
      className={[styles.adv, className].filter(Boolean).join(" ")}
      open={open}
      onToggle={(e) => onToggle(e.currentTarget.open)}
    >
      <summary>
        <Icon name="tune" />
        {summary}
        <span className="spacer" />
        <Icon name="expand_more" className={styles.chev} />
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
