import { Chip } from "@/ui";
import type { SketchStyle } from "@/lib/api/types";
import { garmentTitle, styleTitle } from "./copy";
import styles from "./SketchOptionsForm.module.css";

export function SketchOptionsForm({
  garmentTypes,
  styles: allStyles,
  garment,
  selected,
  onGarment,
  onStyles,
}: {
  garmentTypes: string[];
  styles: SketchStyle[];
  garment: string;
  selected: SketchStyle[];
  onGarment: (g: string) => void;
  onStyles: (s: SketchStyle[]) => void;
}) {
  const toggle = (s: SketchStyle) => {
    const on = selected.includes(s);
    if (on && selected.length === 1) return; // keep at least one
    const next = on ? selected.filter((x) => x !== s) : [...selected, s];
    onStyles(allStyles.filter((x) => next.includes(x))); // order follows the config
  };
  return (
    <>
      <div className="sec">
        <span className="sec__t" id="garment-label">
          Garment type
        </span>
        <div
          className={styles.chips}
          role="radiogroup"
          aria-labelledby="garment-label"
        >
          {garmentTypes.map((g) => (
            <Chip
              key={g}
              role="radio"
              pressed={garment === g}
              onClick={() => onGarment(g)}
            >
              {garmentTitle(g)}
            </Chip>
          ))}
        </div>
      </div>
      <div className="sec">
        <span className="sec__t" id="styles-label">
          Sketch styles <span className="muted small">(1–3)</span>
        </span>
        <div
          className={styles.chips}
          role="group"
          aria-labelledby="styles-label"
        >
          {allStyles.map((s) => (
            <Chip
              key={s}
              pressed={selected.includes(s)}
              onClick={() => toggle(s)}
            >
              {styleTitle(s)}
            </Chip>
          ))}
        </div>
      </div>
    </>
  );
}
