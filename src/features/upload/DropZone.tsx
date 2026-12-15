"use client";

import { useRef, useState } from "react";
import { CatIcon } from "@/ui";
import type { DeclaredKind } from "@/lib/api/types";
import styles from "./DropZone.module.css";

export function DropZone({
  mode,
  onFile,
  disabled,
}: {
  mode: DeclaredKind;
  onFile: (file: File) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const photo = mode === "photo";
  return (
    <>
      <button
        type="button"
        className={`${styles.drop} ${over ? styles.over : ""}`}
        aria-describedby="drophelp"
        disabled={disabled}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
      >
        <span className={styles.inner}>
          <CatIcon icon="upload" size={56} />
          <span className={styles.title}>
            {photo
              ? "Drop a garment photo here, or choose a file"
              : "Drop your flat sketch here, or choose a file"}
          </span>
          <span className="small muted" id="drophelp">
            JPG or PNG · up to 20 MB · 256–8000 px a side · front and back in
            one image works best
          </span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        hidden
        aria-label="Choose an image"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
    </>
  );
}
