import type { ElementType, ReactNode } from "react";
import styles from "./Card.module.css";

export function Card({
  roomy,
  as: Tag = "div",
  className,
  children,
  ...rest
}: {
  roomy?: boolean;
  as?: "section" | "aside" | "div";
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  const Comp: ElementType = Tag;
  return (
    <Comp
      {...rest}
      className={[styles.card, roomy && styles.roomy, className]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </Comp>
  );
}
