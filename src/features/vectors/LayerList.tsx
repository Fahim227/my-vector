import { Card, CatIcon } from "@/ui";
import type { VectorResult } from "@/lib/api/types";
import { layerIcon } from "./layerIcons";
import styles from "./Vectors.module.css";

export function LayerList({ layers }: { layers: VectorResult["layers"] }) {
  return (
    <Card className={styles.layers}>
      <h2 className={styles.cardTitle}>Layers</h2>
      {layers.map((l) => (
        <div key={l.name} className={styles.layer}>
          <CatIcon icon={layerIcon(l.name)} size={32} />
          <span className={styles.layerName}>{l.name}</span>
          <span className={styles.layerCount}>
            {l.paths}
            <small>{l.paths === 1 ? " path" : " paths"}</small>
          </span>
        </div>
      ))}
    </Card>
  );
}
