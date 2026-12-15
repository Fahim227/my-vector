"use client";

import { useRef, useState } from "react";
import { Icon } from "@/ui";
import type { SketchOption } from "@/lib/api/types";
import { STYLE_COPY } from "./copy";
import styles from "./Sketches.module.css";

/** Signed image URLs last 15 minutes: on the first <img> error, ask for a fresh one, once. */
export function SketchCard({
  option,
  checked,
  onSelect,
  onImageError,
}: {
  option: SketchOption;
  checked: boolean;
  onSelect: () => void;
  onImageError: () => Promise<string | null>;
}) {
  const [src, setSrc] = useState(option.image_url);
  const retried = useRef(false);
  const copy = STYLE_COPY[option.style];
  return (
    <label className={styles.card}>
      <input
        type="radio"
        name="sketch-option"
        value={option.id}
        checked={checked}
        onChange={onSelect}
      />
      <img
        src={src}
        alt={`${copy.title} flat sketch option`}
        onError={() => {
          if (retried.current) return;
          retried.current = true;
          void onImageError().then((url) => {
            if (url) setSrc(url);
          });
        }}
      />
      <span className={styles.cardHead}>
        {copy.title}
        <Icon
          name={checked ? "check_circle" : "radio_button_unchecked"}
          className={styles.chk}
        />
      </span>
      <span className="small muted">{copy.description}</span>
    </label>
  );
}
