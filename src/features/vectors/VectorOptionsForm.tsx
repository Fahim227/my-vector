import { Chip, Toggle } from "@/ui";
import type { Format, VectorOptions } from "@/lib/api/types";
import styles from "./VectorOptionsForm.module.css";

const TOGGLES = [
  [
    "detect_stitching",
    "Detect dashed stitching",
    "Rebuild top-stitching as dashed paths",
  ],
  [
    "separate_hardware",
    "Zippers and buttons as their own groups",
    "Off: traced as plain lines",
  ],
  ["keep_line_weights", "Keep exact line weights", "Off: one weight per layer"],
] as const;

export function VectorOptionsForm({
  formats,
  value,
  onChange,
  compact,
}: {
  formats: Format[];
  value: VectorOptions;
  onChange: (v: VectorOptions) => void;
  compact?: boolean;
}) {
  const toggleFormat = (f: Format) => {
    const on = value.formats.includes(f);
    if (on && value.formats.length === 1) return; // keep at least one
    onChange({
      ...value,
      formats: on
        ? value.formats.filter((x) => x !== f)
        : [...value.formats, f],
    });
  };
  return (
    <>
      <div className={styles.toggles}>
        {TOGGLES.map(([key, title, description]) => (
          <Toggle
            key={key}
            checked={value[key]}
            onChange={(checked) => onChange({ ...value, [key]: checked })}
            title={title}
            description={compact ? undefined : description}
          />
        ))}
      </div>
      <div className="sec" style={{ marginTop: 4 }}>
        <span className="sec__t" id="formats-label">
          Files to create
        </span>
        <div
          className={styles.chips}
          role="group"
          aria-labelledby="formats-label"
        >
          {formats.map((f) => (
            <Chip
              key={f}
              pressed={value.formats.includes(f)}
              onClick={() => toggleFormat(f)}
            >
              {f.toUpperCase()}
            </Chip>
          ))}
        </div>
        <span className="small muted">
          SVG keeps the layer names Illustrator shows. ZIP bundles the others.
        </span>
      </div>
    </>
  );
}
