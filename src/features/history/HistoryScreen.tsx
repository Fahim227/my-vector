"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { GlobalBanner, useBanner } from "@/features/jobs";
import type { ApiProblem } from "@/lib/api/problem";
import type { JobListItem, JobType } from "@/lib/api/types";
import { Button, Card, Chip } from "@/ui";
import { JobRow } from "./JobRow";
import {
  useActiveJobs,
  useJobHistory,
  type HistoryStatus,
} from "./useJobHistory";
import styles from "./History.module.css";

const TYPES: { value: JobType | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "vector", label: "Vector" },
  { value: "sketch", label: "Sketches" },
];
const STATUSES: { value: HistoryStatus | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "succeeded", label: "Finished" },
  { value: "failed", label: "Failed" },
  { value: "canceled", label: "Canceled" },
];

function Filter<T>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.chips} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <Chip
          key={o.label}
          role="radio"
          pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

function JobRows({ jobs }: { jobs: JobListItem[] }) {
  return (
    <ul className={styles.list}>
      {jobs.map((job) => (
        <JobRow key={job.id} job={job} />
      ))}
    </ul>
  );
}

export function HistoryScreen() {
  const [type, setType] = useState<JobType | undefined>();
  const [status, setStatus] = useState<HistoryStatus | undefined>();
  const active = useActiveJobs(type);
  const history = useJobHistory({ status, type });
  const banner = useBanner();
  const blocked = banner.primaryBlockedUntil !== null;

  const showError = useEffectEvent((error: ApiProblem) => {
    const nextPageFailed = history.isFetchNextPageError;
    banner.show(error, {
      retry: () => {
        banner.dismiss();
        void (nextPageFailed ? history.fetchNextPage() : history.refetch());
      },
    });
  });
  const { error } = history;
  useEffect(() => {
    if (error && error.code !== "invalid_cursor") showError(error);
  }, [error]);

  // Pages can overlap when jobs end between two requests.
  const finished = [
    ...new Map(
      history.data?.pages.flatMap((p) => p.items).map((j) => [j.id, j]),
    ).values(),
  ];
  const finishedIds = new Set(finished.map((j) => j.id));
  const running = active.data?.items.filter((j) => !finishedIds.has(j.id));

  const refresh = () => {
    banner.dismiss();
    void active.refetch();
    void history.refetch();
  };

  return (
    <div className={styles.screen}>
      <div>
        <h1 className="h1">Your jobs</h1>
        <p className={`lead ${styles.lead}`}>
          Jobs started in this browser in the last 24 hours. Clearing site data
          or using a private window starts a new list.
        </p>
      </div>
      <GlobalBanner />
      <div className="row">
        <Filter label="Type" options={TYPES} value={type} onChange={setType} />
        <span className="spacer" />
        <Button
          variant="secondary"
          size="sm"
          icon="refresh"
          disabled={blocked}
          onClick={refresh}
        >
          Refresh
        </Button>
      </div>

      <Card as="section" roomy aria-label="Running" className={styles.section}>
        <h2 className={styles.heading}>Running</h2>
        {running ? (
          <>
            {active.isError ? (
              <p className={`muted ${styles.note}`}>
                Live updates are delayed.
              </p>
            ) : null}
            {running.length ? (
              <JobRows jobs={running} />
            ) : (
              <p className={`muted ${styles.note}`}>Nothing is running.</p>
            )}
          </>
        ) : (
          <p className={`muted ${styles.note}`}>
            {active.isError ? "Can't load running jobs right now." : "Loading…"}
          </p>
        )}
      </Card>

      <Card as="section" roomy aria-label="History" className={styles.section}>
        <h2 className={styles.heading}>History</h2>
        <Filter
          label="Status"
          options={STATUSES}
          value={status}
          onChange={setStatus}
        />
        {history.data ? (
          finished.length ? (
            <JobRows jobs={finished} />
          ) : (
            <p className={`muted ${styles.note}`}>
              {type || status
                ? "No jobs match these filters."
                : "No finished jobs yet."}
            </p>
          )
        ) : history.isError ? (
          <p role="alert" className={styles.note}>
            Can&apos;t load your jobs right now.
          </p>
        ) : (
          <p className={`muted ${styles.note}`}>Loading…</p>
        )}
        {history.hasNextPage ? (
          <Button
            variant="secondary"
            busy={history.isFetchingNextPage}
            disabled={blocked}
            onClick={() => {
              if (!history.isFetching) void history.fetchNextPage();
            }}
          >
            Load more
          </Button>
        ) : null}
      </Card>
    </div>
  );
}
