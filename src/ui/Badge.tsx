import type { ReactNode } from "react";
import styles from "./Badge.module.css";

export function Badge({
  tone,
  children,
}: {
  tone: "brand" | "amber" | "navy" | "over";
  children: ReactNode;
}) {
  return (
    <span
      className={[styles.badge, tone !== "brand" && styles[tone]]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}
