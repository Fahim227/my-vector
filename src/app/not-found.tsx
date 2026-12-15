import Link from "next/link";
import styles from "./status.module.css";

export default function NotFound() {
  return (
    <section className={styles.state}>
      <h1 className="h1">Page not found</h1>
      <p className="lead">This page doesn&apos;t exist.</p>
      <Link href="/" className={styles.link}>
        Start over
      </Link>
    </section>
  );
}
