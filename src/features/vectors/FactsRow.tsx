import styles from "./Vectors.module.css";
import { hoursLeft } from "@/lib/format";

export function FactsRow({
  garments,
  lineF1,
  expiresAt,
}: {
  garments: number | null;
  lineF1: number | null;
  expiresAt: Date;
}) {
  return (
    <div className={styles.facts}>
      <span>
        Garments found <b>{garments ?? "–"}</b>
      </span>
      {lineF1 !== null ? (
        <span>
          Line accuracy <b>{(lineF1 * 100).toFixed(1)}%</b>
        </span>
      ) : null}
      <span>
        Files are deleted in <b>{hoursLeft(expiresAt)} h</b>
      </span>
    </div>
  );
}
