import { Icon } from "@/ui";
import type { DeclaredKind, Upload } from "@/lib/api/types";
import styles from "./FileCard.module.css";

export function KindHint({
  upload,
  mode,
  onSwitchMode,
}: {
  upload: Upload;
  mode: DeclaredKind;
  onSwitchMode: (k: DeclaredKind) => void;
}) {
  const { detected_kind: detected, kind_confidence: confidence } = upload;
  if (detected === "unknown") return null;
  if (detected === mode) {
    return (
      <span className={`${styles.hint} ${styles.ok}`}>
        <Icon name="check_circle" />
        Looks like a {detected === "photo" ? "garment photo" : "flat sketch"} ✓
      </span>
    );
  }
  if (confidence < 0.8) return null;
  return (
    <span className={`${styles.hint} ${styles.warn}`}>
      <Icon name="info" />
      This looks like a {detected === "photo" ? "photo" : "flat sketch"}.{" "}
      <button
        type="button"
        className={styles.link}
        onClick={() => onSwitchMode(detected)}
      >
        Switch to{" "}
        {detected === "photo" ? "Garment photo" : "I have a flat sketch"}
      </button>
    </span>
  );
}
