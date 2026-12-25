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

/** Running and finished jobs of this browser, or of everyone with `adminKey`. */
function JobLists({
  adminKey,
  onDenied,
}: {
  adminKey?: AdminKey;
  onDenied?: (error: ApiProblem) => void;
}) {
  const isAdmin = adminKey !== undefined;
  const [type, setType] = useState<JobType | undefined>();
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
              {type || status
                ? "No jobs match these filters."
                : "No finished jobs yet."}
            </p>
          )
        ) : history.isError ? (
          <p role="alert" className={styles.note}>
            Can&apos;t load the job history right now.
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

/** The key stays in memory: it is gone after a reload or on "Lock". */
function AdminKeyForm({
  message,
  onSubmit,
}: {
  message: string | null;
  onSubmit: (key: string) => void;
}) {
  const [value, setValue] = useState("");
  const key = value.trim();
  return (
    <Card as="section" roomy aria-label="Unlock all jobs">
      <form
        className={styles.section}
        onSubmit={(e) => {
          e.preventDefault();
          if (key) onSubmit(key);
        }}
      >
        <label className={styles.heading} htmlFor="admin-key">
          Admin key
        </label>
        {/* No name attribute, so the key can never end up in a form URL. */}
        <input
          id="admin-key"
          className={styles.input}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {message ? (
          <p role="alert" className={styles.note}>
            {message}
          </p>
        ) : null}
        <p className={`small muted ${styles.note}`}>
          The ADMIN_API_KEY of the server. It isn&apos;t saved, so you enter it
          again after a reload.
        </p>
        <div>
          <Button variant="primary" type="submit" disabled={!key}>
            Show all jobs
          </Button>
        </div>
      </form>
    </Card>
  );
}

const SCOPES: { value: "mine" | "all"; label: string }[] = [
  { value: "mine", label: "This browser" },
  { value: "all", label: "All jobs" },
];

export function HistoryScreen() {
  const banner = useBanner();
  const [scope, setScope] = useState<"mine" | "all">("mine");
  // null: try the key of the web server. undefined: ask for one.
  const [adminKey, setAdminKey] = useState<AdminKey | undefined>(null);
  const [message, setMessage] = useState<string | null>(null);
  const all = scope === "all";

  const lock = (reason: string | null) => {
    setAdminKey(undefined);
    setMessage(reason);
  };

  return (
    <div className={styles.screen}>
      <div>
        <h1 className="h1">{all ? "All jobs" : "Your jobs"}</h1>
        <p className={`lead ${styles.lead}`}>
          {all
            ? "Every job on the server in the last 24 hours, from all browsers."
            : "Jobs started in this browser in the last 24 hours. Clearing site data or using a private window starts a new list."}
        </p>
      </div>
      <div className="row">
        <Filter
          label="Show"
          options={SCOPES}
          value={scope}
          onChange={(v) => {
            banner.dismiss();
            setScope(v);
            // Every tap checks the web server's key again, unless one was typed.
            if (!adminKey) {
              setMessage(null);
              setAdminKey(null);
            }
          }}
        />
        {all && adminKey ? (
          <>
            <span className="spacer" />
            <Button
              variant="secondary"
              size="sm"
              icon="lock"
              onClick={() => {
                banner.dismiss();
                lock(null);
              }}
            >
              Lock
            </Button>
          </>
        ) : null}
      </div>
      <GlobalBanner />
      {!all ? (
        <JobLists key="mine" />
      ) : adminKey !== undefined ? (
        <JobLists
          key={adminKey === null ? "all-server-key" : "all"}
          adminKey={adminKey}
          onDenied={(e) =>
            lock(
              e.code === "admin_key_missing"
                ? null
                : e.code === "unauthorized"
                  ? adminKey === null
                    ? "The server didn't accept the ADMIN_API_KEY from .env."
                    : "The server didn't accept this key."
                  : "The admin list isn't available on this server. Check that ADMIN_API_KEY is set there.",
            )
          }
        />
      ) : (
        <AdminKeyForm
          message={message}
          onSubmit={(key) => {
            setMessage(null);
            setAdminKey(key);
          }}
        />
      )}
    </div>
  );
}
