import { CatIcon, Icon } from "@/ui";
import type { DeclaredKind } from "@/lib/api/types";
import styles from "./ModePicker.module.css";

interface Card {
  value: DeclaredKind;
  title: string;
  description: string;
  icon: string;
  color: string;
}

const CARDS: Card[] = [
  {
    value: "flat_sketch",
    title: "I have a flat sketch",
    description: "Trace my 2D flat straight to vector.",
    icon: "checkroom",
    color: "var(--amber)",
  },
  {
    value: "photo",
    title: "Garment photo",
    description: "AI draws flat sketches first, then I pick one.",
    icon: "photo_camera",
    color: "var(--brand)",
  },
];

export function ModePicker({
  value,
  aiEnabled,
  onChange,
}: {
  value: DeclaredKind;
  aiEnabled: boolean;
  onChange: (k: DeclaredKind) => void;
}) {
  return (
    <fieldset className={styles.modes}>
      <legend className="sr">What are you uploading?</legend>
      {CARDS.map((c) => {
        const disabled = c.value === "photo" && !aiEnabled;
        const checked = value === c.value;
        return (
          <label
            key={c.value}
            className={`${styles.mode} ${disabled ? styles.off : ""}`}
          >
            <input
              type="radio"
              name="mode"
              value={c.value}
              checked={checked}
              disabled={disabled}
              onChange={() => onChange(c.value)}
            />
            <CatIcon icon={c.icon} color={c.color} size={40} />
            <span className={styles.text}>
              <span className={styles.t}>{c.title}</span>
              <span className={styles.d}>
                {disabled ? "AI sketches are off right now." : c.description}
              </span>
            </span>
            <Icon
              name={checked ? "check_circle" : "radio_button_unchecked"}
              className={styles.chk}
            />
          </label>
        );
      })}
    </fieldset>
  );
}
