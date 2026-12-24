import { Button, Card } from "@/ui";
import { GlobalBanner, type JobOrigin } from "@/features/jobs";
import { apiUrl } from "@/lib/api/client";
import type { Job, VectorResult } from "@/lib/api/types";
import { DownloadCard } from "./DownloadCard";
import { FactsRow } from "./FactsRow";
import { LayerList } from "./LayerList";
import styles from "./Vectors.module.css";

const STYLE_TITLE = {
  technical: "Technical detail",
  clean: "Clean outline",
  bold: "Bold presentation",
};

export function ResultView({
  job,
  origin,
  onOtherOptions,
  onTryAnotherStyle,
  onNewImage,
}: {
  job: Job & { result: VectorResult };
  origin: JobOrigin | undefined;
  onOtherOptions: () => void;
  onTryAnotherStyle?: () => void;
  onNewImage: () => void;
}) {
  const { result } = job;
  const previewPath = result.files.svg ?? result.files.png;
  const fromSketch =
    origin?.kind === "vector" && origin.source.type === "sketch_option";
  const expiresAt = new Date(
    job.expires_at ?? new Date(job.created_at).getTime() + 24 * 3600e3,
  );
  const sketchStyle = origin?.kind === "vector" ? origin.style : undefined;
  return (
    <>
      <div className={styles.head}>
        <p className="eyebrow">{fromSketch ? "Step 3 of 3" : "Step 2 of 2"}</p>
        <h1 className="h1">Your vector is ready</h1>
        <p className="lead" style={{ margin: 0 }}>
          {sketchStyle
            ? `${STYLE_TITLE[sketchStyle]} sketch`
            : "Your flat sketch"}{" "}
          · every line is an editable path, grouped by garment.
        </p>
      </div>
      <GlobalBanner />
      <div className={styles.cols}>
        <Card as="section">
          {previewPath ? (
            <img
              className={styles.preview}
              src={apiUrl(previewPath)}
              alt="Vector preview, front and back"
            />
          ) : null}
          <FactsRow
            garments={result.garments}
            lineF1={result.accuracy?.line_f1 ?? null}
            expiresAt={expiresAt}
          />
        </Card>
        <aside className={styles.side}>
          <DownloadCard files={result.files} />
          <LayerList layers={result.layers} />
          <div className="row">
            {onTryAnotherStyle ? (
              <Button
                variant="secondary"
                size="sm"
                icon="arrow_back"
                onClick={onTryAnotherStyle}
              >
                Try another style
              </Button>
            ) : !fromSketch ? (
              <Button
                variant="secondary"
                size="sm"
                icon="tune"
                onClick={onOtherOptions}
              >
                Convert with other options
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              icon="add_photo_alternate"
              onClick={onNewImage}
            >
              New image
            </Button>
          </div>
        </aside>
      </div>
    </>
  );
}
