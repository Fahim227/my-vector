import type { components } from "./schema";

type S = components["schemas"];

export type Format = S["Format"];
export type SketchStyle = S["SketchStyle"];
export type DeclaredKind = S["DeclaredKind"];
export type JobStatus = S["JobStatus"];
export type Config = S["Config"];
export type VectorOptions = S["VectorOptions"];
/** Never contains outer_line_fill: the API rejects it with a 422. */
export type VectorOptionsInput = S["VectorOptionsInput"];
export type Upload = S["Upload"];
export type SketchOption = S["SketchOption"];
export type SketchResult = S["SketchResult"];
export type VectorResult = S["VectorResult"];
export type Job = S["Job"];
export type JobListItem = S["JobListItem"];
export type JobList = S["JobList"];
export type JobType = JobListItem["type"];
export type VectorSource = S["VectorSource"];
export type SketchJobCreate = S["SketchJobCreate"];
export type VectorJobCreate = S["VectorJobCreate"];

export interface ListJobsParams {
  status?: JobStatus[];
  type?: JobType;
  /** ISO 8601 with offset, inclusive. */
  createdAfter?: string;
  /** ISO 8601 with offset, exclusive. */
  createdBefore?: string;
  /** 1 to 100; the API default is 20. */
  limit?: number;
  /** `next_cursor` of the previous page; send the same filters with it. */
  cursor?: string;
}

export type JobEventType = "progress" | "completed" | "failed" | "canceled";
export interface JobEvent {
  seq: number;
  type: JobEventType;
  status: JobStatus;
  stage: string | null;
  progress: number;
  message: string | null;
  job_url: string;
}

export function isSketchResult(
  r: SketchResult | VectorResult | null | undefined,
): r is SketchResult {
  return !!r && "options" in r;
}

export function isVectorResult(
  r: SketchResult | VectorResult | null | undefined,
): r is VectorResult {
  return !!r && "files" in r;
}
