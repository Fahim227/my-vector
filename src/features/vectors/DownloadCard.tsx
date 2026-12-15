import { ButtonLink, Card } from "@/ui";
import { apiUrl } from "@/lib/api/client";
import type { Format, VectorResult } from "@/lib/api/types";
import styles from "./Vectors.module.css";

const OTHERS: { format: Format; label: string }[] = [
  { format: "pdf", label: "PDF" },
  { format: "eps", label: "EPS" },
  { format: "png", label: "PNG preview" },
  { format: "zip", label: "All (.zip)" },
];

export function DownloadCard({ files }: { files: VectorResult["files"] }) {
  const others = OTHERS.filter((o) => files[o.format]);
  return (
    <Card roomy className={styles.stack}>
      <h2 className={styles.cardTitle}>Download</h2>
      {files.svg ? (
        <ButtonLink
          variant="primary"
          block
          icon="download"
          href={apiUrl(files.svg)}
          download
        >
          SVG for Illustrator
        </ButtonLink>
      ) : null}
      {others.length ? (
        <div className={styles.dlgrid}>
          {others.map((o) => (
            <ButtonLink
              key={o.format}
              variant="secondary"
              size="sm"
              href={apiUrl(files[o.format] as string)}
              download
            >
              {o.label}
            </ButtonLink>
          ))}
        </div>
      ) : null}
      <span className="small muted">
        The SVG keeps named layers. PDF and EPS keep editable paths but not
        layer names.
      </span>
    </Card>
  );
}
