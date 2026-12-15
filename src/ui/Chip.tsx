import type { ReactNode } from "react";
import styles from "./Chip.module.css";

export function Chip({
  pressed,
  onClick,
  children,
  role,
  disabled,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  role?: "radio";
  disabled?: boolean;
}) {
  const cls = [styles.chip, pressed && styles.on].filter(Boolean).join(" ");
  return role === "radio" ? (
    <button
      type="button"
      role="radio"
      aria-checked={pressed}
      className={cls}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  ) : (
    <button
      type="button"
      aria-pressed={pressed}
      className={cls}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
