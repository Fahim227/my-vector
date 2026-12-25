import createClient from "openapi-fetch";
import type { paths } from "./schema";
import { getClientId } from "./clientId";
import { ApiProblem, toApiProblem } from "./problem";
import type {
  Config,
  DeclaredKind,
  Job,
  JobList,
  ListJobsParams,
  SketchJobCreate,
  SketchOption,
  Upload,
  VectorJobCreate,
} from "./types";

const base = process.env.NEXT_PUBLIC_API_BASE_URL;
if (!base) {
  throw new Error("NEXT_PUBLIC_API_BASE_URL is not set");
}
export const API_BASE = base.replace(/\/+$/, "");

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** "web_" + 22 base62 characters; matches ^[A-Za-z0-9._:-]{1,128}$ */
export function newRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(22));
  return "web_" + Array.from(bytes, (b) => BASE62[b % 62]).join("");
}

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  retryAfter: number | null;
}

export interface ApiResult<T> {
  data: T;
  rateLimit: RateLimitInfo;
  requestId: string;
}

function num(v: string | null): number | null {
  if (v === null || v.trim() === "" || Number.isNaN(Number(v))) return null;
  return Number(v);
}

export function parseRateLimit(headers: Headers): RateLimitInfo {
  return {
    limit: num(headers.get("ratelimit-limit")),
    remaining: num(headers.get("ratelimit-remaining")),
    retryAfter: num(headers.get("retry-after")),
  };
}

const client = createClient<paths>({
  baseUrl: API_BASE,
  // Resolve fetch at call time so test doubles installed later still apply.
  fetch: (request) => globalThis.fetch(request),
});

async function call<T>(
  requestId: string,
  run: () => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<ApiResult<T>> {
  let res: { data?: T; error?: unknown; response: Response };
  try {
    res = await run();
  } catch (e) {
    if (e instanceof TypeError) throw ApiProblem.network(requestId);
    throw e;
  }
  if (res.error !== undefined || res.data === undefined) {
    throw toApiProblem(
      res.response.status,
      res.error,
      res.response.headers,
      requestId,
    );
  }
  return {
    data: res.data,
    rateLimit: parseRateLimit(res.response.headers),
    requestId,
  };
}

export async function getConfig(): Promise<Config> {
  const id = newRequestId();
  const r = await call<Config>(id, () =>
    client.GET("/v1/config", { headers: { "X-Request-Id": id } }),
  );
  return r.data;
}

export async function getUpload(uploadId: string): Promise<Upload> {
  const id = newRequestId();
  const r = await call<Upload>(id, () =>
    client.GET("/v1/uploads/{upload_id}", {
      params: { path: { upload_id: uploadId } },
      headers: { "X-Request-Id": id },
    }),
  );
  return r.data;
}

export function createSketchJob(
  body: SketchJobCreate,
  idempotencyKey: string,
): Promise<ApiResult<Job>> {
  const id = newRequestId();
  return call<Job>(id, () =>
    client.POST("/v1/sketch-jobs", {
      body,
      headers: {
        "X-Request-Id": id,
        "Idempotency-Key": idempotencyKey,
        "X-Client-Id": getClientId(),
      },
    }),
  );
}

export function createVectorJob(
  body: VectorJobCreate,
  idempotencyKey: string,
): Promise<ApiResult<Job>> {
  const id = newRequestId();
  return call<Job>(id, () =>
    client.POST("/v1/vector-jobs", {
      body,
      headers: {
        "X-Request-Id": id,
        "Idempotency-Key": idempotencyKey,
        "X-Client-Id": getClientId(),
      },
    }),
  );
}

function listQuery(params: ListJobsParams) {
  return {
    status: params.status,
    type: params.type,
    created_after: params.createdAfter,
    created_before: params.createdBefore,
    limit: params.limit,
    cursor: params.cursor,
  };
}

/** Jobs started by this browser in the last 24 hours, newest first. */
export async function listJobs(params: ListJobsParams = {}): Promise<JobList> {
  const id = newRequestId();
  const r = await call<JobList>(id, () =>
    client.GET("/v1/jobs", {
      params: {
        query: listQuery(params),
        header: { "X-Client-Id": getClientId() },
      },
      headers: { "X-Request-Id": id },
    }),
  );
  return r.data;
}

/**
 * Every job on the server. `adminKey` is a server secret typed in by the
 * operator: never store it, log it, or put it in a URL or a query key.
 */
export async function listAdminJobs(
  adminKey: string,
  params: ListJobsParams = {},
): Promise<JobList> {
  const id = newRequestId();
  const r = await call<JobList>(id, () =>
    client.GET("/v1/admin/jobs", {
      params: {
        query: listQuery(params),
        header: { Authorization: `Bearer ${adminKey}` },
      },
      headers: { "X-Request-Id": id },
    }),
  );
  return r.data;
}

/**
 * Every job on the server, through the web server's own route next to the admin
 * page, which adds the key from its environment. The path comes from the current
 * URL so that the unlisted address is not in the JavaScript of other pages.
 */
export async function listAdminJobsWithServerKey(
  params: ListJobsParams = {},
): Promise<JobList> {
  const id = newRequestId();
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(listQuery(params))) {
    for (const v of [value ?? []].flat()) query.append(name, String(v));
  }
  const path = window.location.pathname.replace(/\/+$/, "");
  const r = await call<JobList>(id, async () => {
    const response = await fetch(
      `${window.location.origin}${path}/jobs?${query}`,
      { headers: { "X-Request-Id": id } },
    );
    const body: unknown = await response.json().catch(() => null);
    return response.ok && body
      ? { data: body as JobList, response }
      : { error: body, response };
  });
  return r.data;
}

export async function getJob(jobId: string): Promise<Job> {
  const id = newRequestId();
  const r = await call<Job>(id, () =>
    client.GET("/v1/jobs/{job_id}", {
      params: { path: { job_id: jobId } },
      headers: { "X-Request-Id": id },
    }),
  );
  return r.data;
}

export async function cancelJob(jobId: string): Promise<Job> {
  const id = newRequestId();
  const r = await call<Job>(id, () =>
    client.POST("/v1/jobs/{job_id}/cancel", {
      params: { path: { job_id: jobId } },
      headers: { "X-Request-Id": id },
    }),
  );
  return r.data;
}

export async function getSketchOption(optionId: string): Promise<SketchOption> {
  const id = newRequestId();
  const r = await call<SketchOption>(id, () =>
    client.GET("/v1/sketch-options/{option_id}", {
      params: { path: { option_id: optionId } },
      headers: { "X-Request-Id": id },
    }),
  );
  return r.data;
}

export function jobEventsUrl(jobId: string): string {
  return `${API_BASE}/v1/jobs/${jobId}/events`;
}

export function apiUrl(path: string): string {
  return API_BASE + path;
}

function parseHeaders(raw: string): Headers {
  const h = new Headers();
  raw
    .trim()
    .split(/[\r\n]+/)
    .forEach((line) => {
      const i = line.indexOf(":");
      if (i > 0) h.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
    });
  return h;
}

/** XMLHttpRequest because fetch cannot report upload progress. */
export function createUpload(
  file: File,
  declaredKind: DeclaredKind,
  opts: { onProgress?: (pct: number) => void; signal?: AbortSignal } = {},
): Promise<ApiResult<Upload>> {
  const requestId = newRequestId();
  return new Promise((resolve, reject) => {
    const { signal } = opts;
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/v1/uploads`);
    xhr.setRequestHeader("X-Request-Id", requestId);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && opts.onProgress) {
        opts.onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      const headers = parseHeaders(xhr.getAllResponseHeaders());
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body) {
        resolve({
          data: body as Upload,
          rateLimit: parseRateLimit(headers),
          requestId,
        });
      } else {
        reject(toApiProblem(xhr.status, body, headers, requestId));
      }
    };
    xhr.onerror = () => reject(ApiProblem.network(requestId));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    const form = new FormData();
    form.append("file", file);
    form.append("declared_kind", declaredKind);
    xhr.send(form);
  });
}
