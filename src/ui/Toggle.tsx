import styles from "./Toggle.module.css";

export function Toggle({
  checked,
  onChange,
  title,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  description?: string;
}) {
  return (
    <label className={styles.tog}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={styles.text}>
        <span className={styles.t}>{title}</span>
        {description ? <span className={styles.d}>{description}</span> : null}
      </span>
    </label>
  );
}
