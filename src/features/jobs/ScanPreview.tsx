import styles from "./Jobs.module.css";

export function ScanPreview({ src, alt }: { src: string | null; alt: string }) {
  return (
    <div className={styles.scan}>
      {src ? (
        <img src={src} alt={alt} />
      ) : (
        <div className={styles.placeholder} role="img" aria-label={alt} />
      )}
    </div>
  );
}
