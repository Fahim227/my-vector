"use client";

import { GlobalBanner } from "@/features/jobs";
import { JobLists } from "./JobLists";
import styles from "./History.module.css";

/** The vector conversions started in this browser. */
export function MyVectorsScreen() {
  return (
    <div className={styles.screen}>
      <div>
        <h1 className="h1">My Vectors</h1>
        <p className={`lead ${styles.lead}`}>
          Images you converted in this browser in the last 24 hours. Clearing
          site data or using a private window starts a new list.
        </p>
      </div>
      <GlobalBanner />
      <JobLists />
    </div>
  );
}
