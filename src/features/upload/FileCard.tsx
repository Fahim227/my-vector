import { Button } from "@/ui";
import { formatBytes } from "@/lib/format";
import type { DeclaredKind, Upload } from "@/lib/api/types";
import { KindHint } from "./KindHint";
import styles from "./FileCard.module.css";

export function FileCard({
  previewSrc,
  filename,
  width,
  height,
  sizeBytes,
  uploading,
  progress,
  upload,
  mode,
  onSwitchMode,
  onReplace,
}: {
  previewSrc: string;
  filename: string;
  width?: number;
  height?: number;
  sizeBytes: number;
  uploading: boolean;
  progress: number;
  upload: Upload | null;
  mode: DeclaredKind;
  onSwitchMode: (k: DeclaredKind) => void;
  onReplace: () => void;
}) {
  return (
    <div className={styles.card}>
      <img src={previewSrc} alt="Your uploaded image" />
      <div className={styles.body}>
        <span className={styles.name}>{filename}</span>
        <span className="small muted">
          {width ?? "?"} × {height ?? "?"} px · {formatBytes(sizeBytes)}
        </span>
        {uploading ? (
          <>
            <span className="small muted">Uploading…</span>
            <div
              className={styles.upbar}
              role="progressbar"
              aria-label="Upload progress"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i style={{ width: `${progress}%` }} />
            </div>
          </>
        ) : upload ? (
          <KindHint upload={upload} mode={mode} onSwitchMode={onSwitchMode} />
        ) : null}
        {upload ? (
          <span className="small muted">
            Kept until{" "}
            {new Date(upload.expires_at).toLocaleString([], {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </span>
        ) : null}
      </div>
      <Button variant="secondary" size="sm" onClick={onReplace}>
        Replace
      </Button>
    </div>
  );
}
