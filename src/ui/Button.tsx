import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import { Icon } from "./Icon";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "danger" | "amber";

interface Common {
  variant: Variant;
  size?: "md" | "sm";
  block?: boolean;
  icon?: string;
}

function classes({
  variant,
  size = "md",
  block,
  className,
}: Common & { className?: string }) {
  return [
    styles.btn,
    styles[variant],
    size === "sm" && styles.sm,
    block && styles.block,
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export function Button({
  variant,
  size,
  block,
  icon,
  busy,
  className,
  children,
  type = "button",
  ...rest
}: Common & { busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      {...rest}
      className={classes({ variant, size, block, className })}
      aria-busy={busy || undefined}
    >
      {busy ? (
        <Icon name="progress_activity" spin />
      ) : icon ? (
        <Icon name={icon} />
      ) : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  block,
  icon,
  className,
  children,
  ...rest
}: Common & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a {...rest} className={classes({ variant, size, block, className })}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </a>
  );
}
