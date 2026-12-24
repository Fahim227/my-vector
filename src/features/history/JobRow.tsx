import Link from "next/link";
import { jobErrorCopy, stageLabel } from "@/features/jobs";
import { apiUrl } from "@/lib/api/client";
import { hoursLeft } from "@/lib/format";
import type { Format, JobListItem, JobStatus } from "@/lib/api/types";
import { Badge, ButtonLink, ProgressBar } from "@/ui";
import styles from "./History.module.css";

const FORMATS: Format[] = ["svg", "pdf", "eps", "png", "zip"];

const STATUS: Record<
  JobStatus,
  { label: string; tone: "brand" | "amber" | "navy" | "over" }
> = {
  queued: { label: "Queued", tone: "amber" },
  running: { label: "Running", tone: "navy" },
  succeeded: { label: "Finished", tone: "brand" },
  failed: { label: "Failed", tone: "over" },
  canceled: { label: "Canceled", tone: "amber" },
};

function jobTitle(job: JobListItem): string {
  if (job.type === "sketch") return "AI sketches";
  return job.source.type === "sketch_option"
    ? "Vector from AI sketch"
    : "Vector conversion";
}

export function JobRow({ job }: { job: JobListItem }) {
  const title = jobTitle(job);
  const status = STATUS[job.status];
  const active = job.status === "queued" || job.status === "running";
  const succeeded = job.status === "succeeded";
  const files = succeeded ? job.files : null;
  return (
    <li className={styles.item}>
      <div className="row">
        <Link
          className={styles.title}
          href={`/${job.type === "sketch" ? "sketches" : "vectors"}/${job.id}`}
        >
          {title}
        </Link>
        <Badge tone={status.tone}>{status.label}</Badge>
        <time className="small muted" dateTime={job.created_at}>
          {new Date(job.created_at).toLocaleString([], {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </time>
      </div>
      {active ? (
        <>
          <div className="row">
            <span>{stageLabel(job, null)}</span>
            <span className="spacer" />
            <span className="muted">{job.progress}%</span>
          </div>
          <ProgressBar value={job.progress} label={`${title} progress`} />
        </>
      ) : null}
      {job.status === "failed" ? (
        <span>{jobErrorCopy(job.error?.code).message}</span>
      ) : null}
      {succeeded && job.sketch_options !== null ? (
        <span>
          {job.sketch_options === 1
            ? "1 sketch"
            : `${job.sketch_options} sketches`}
        </span>
      ) : null}
      {files ? (
        <div className={styles.files}>
          {FORMATS.map((format) => {
            const path = files[format];
            return path ? (
              <ButtonLink
                key={format}
                variant="secondary"
                size="sm"
                href={apiUrl(path)}
                aria-label={`Download ${format.toUpperCase()}`}
                download
              >
                {format.toUpperCase()}
              </ButtonLink>
            ) : null;
          })}
        </div>
      ) : null}
      {succeeded ? (
        <span className="small muted">
          Files are deleted in {hoursLeft(new Date(job.expires_at))} h
        </span>
      ) : null}
    </li>
  );
}
