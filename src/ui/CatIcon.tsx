import type { CSSProperties } from "react";
import { Icon } from "./Icon";
import styles from "./CatIcon.module.css";

export function CatIcon({
  icon,
  color = "var(--brand)",
  size = 36,
}: {
  icon: string;
  color?: string;
  size?: number;
}) {
  const style = {
    "--cat": color,
    width: size,
    height: size,
  } as CSSProperties;
  return (
    <span className={styles.cat} style={style}>
      <Icon name={icon} />
    </span>
  );
}
