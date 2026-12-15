"use client";

import { Button } from "@/ui";
import styles from "./status.module.css";

export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <section className={styles.state} role="alert">
      <h1 className="h1">Something went wrong on our side.</h1>
      <Button variant="secondary" icon="refresh" onClick={reset}>
        Retry
      </Button>
    </section>
  );
}
