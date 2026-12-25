"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useBanner } from "@/features/jobs";
import type { ApiProblem } from "@/lib/api/problem";
import type { JobListItem, JobType } from "@/lib/api/types";
import { Button, Card, Chip } from "@/ui";
import { JobRow } from "./JobRow";
import {
  useActiveJobs,
  useJobHistory,
  type AdminKey,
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

function JobRows({
  jobs,
  showDetails,
}: {
  jobs: JobListItem[];
  showDetails: boolean;
}) {
  return (
    <ul className={styles.list}>
      {jobs.map((job) => (
        <JobRow key={job.id} job={job} showDetails={showDetails} />
      ))}
    </ul>
  );
}

/**
 * Running and finished jobs. Without `adminKey`: the vector conversions of this
 * browser. With it: every job on the server, with a type filter and raw details.
 */
export function JobLists({
  adminKey,
  onDenied,
}: {
  adminKey?: AdminKey;
  onDenied?: (error: ApiProblem) => void;
}) {
  const isAdmin = adminKey !== undefined;
  const [type, setType] = useState<JobType | undefined>(
    isAdmin ? undefined : "vector",
  );
  const [status, setStatus] = useState<HistoryStatus | undefined>();
  const active = useActiveJobs({ type, adminKey });
  const history = useJobHistory({ status, type, adminKey });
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
  const denied = isAdmin
    ? [error, active.error].find(
        (e) =>
          e?.code === "unauthorized" ||
          e?.code === "not_found" ||
          e?.code === "admin_key_missing",
      )
    : undefined;
  const deny = useEffectEvent((e: ApiProblem) => onDenied?.(e));
  useEffect(() => {
    if (denied) deny(denied);
    else if (error && error.code !== "invalid_cursor") showError(error);
  }, [error, denied]);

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

  // The key form takes over right after this render.
  if (denied) return null;

  return (
    <>
      <div className="row">
        {isAdmin ? (
          <Filter
            label="Type"
            options={TYPES}
            value={type}
            onChange={setType}
          />
        ) : null}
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
            {active.data?.next_cursor ? (
              <p className={`muted ${styles.note}`}>
                Showing the 100 newest running jobs.
              </p>
            ) : null}
            {running.length ? (
              <JobRows jobs={running} showDetails={isAdmin} />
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
            <JobRows jobs={finished} showDetails={isAdmin} />
          ) : (
            <p className={`muted ${styles.note}`}>
              {isAdmin
                ? type || status
                  ? "No jobs match these filters."
                  : "No finished jobs yet."
                : status
                  ? "No vectors match this filter."
                  : "No vectors yet."}
            </p>
          )
        ) : history.isError ? (
          <p role="alert" className={styles.note}>
            {isAdmin
              ? "Can't load the job history right now."
              : "Can't load your vectors right now."}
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
    </>
  );
}
