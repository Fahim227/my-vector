import { http, HttpResponse, type RequestHandler } from "msw";
import config from "../fixtures/config.json";
import upload201 from "../fixtures/upload-201.json";
import uploadMismatch from "../fixtures/upload-mismatch.json";
import sketchQueued from "../fixtures/sketch-job-queued.json";
import sketchRunning from "../fixtures/sketch-job-running.json";
import sketchSucceeded from "../fixtures/sketch-job-succeeded.json";
import sketchPartial from "../fixtures/sketch-job-partial.json";
import sketchFailed from "../fixtures/sketch-job-failed.json";
import sketchOption from "../fixtures/sketch-option.json";
import vectorQueued from "../fixtures/vector-job-queued.json";
import vectorRunning from "../fixtures/vector-job-running.json";
import vectorSucceeded from "../fixtures/vector-job-succeeded.json";
import vectorFailed from "../fixtures/vector-job-failed.json";
import jobCanceled from "../fixtures/job-canceled.json";
import jobList from "../fixtures/job-list.json";
import problems from "../fixtures/problems.json";

export const API = "http://api.test";

export const fixtures = {
  config,
  upload201,
  uploadMismatch,
  sketchQueued,
  sketchRunning,
  sketchSucceeded,
  sketchPartial,
  sketchFailed,
  sketchOption,
  vectorQueued,
  vectorRunning,
  vectorSucceeded,
  vectorFailed,
  jobCanceled,
  jobList,
  problems,
};

export type ProblemCodeKey = keyof typeof problems;

/** A problem+json response for one of the fixture codes. */
export function problemResponse(
  code: ProblemCodeKey,
  headers: Record<string, string> = {},
  bodyPatch: Record<string, unknown> = {},
) {
  const body = { ...problems[code], ...bodyPatch };
  return HttpResponse.json(body, {
    status: body.status,
    headers: { "content-type": "application/problem+json", ...headers },
  });
}

export const RL_READ = {
  "ratelimit-limit": "120",
  "ratelimit-remaining": "119",
};
export const RL_UPLOAD = {
  "ratelimit-limit": "30",
  "ratelimit-remaining": "29",
};
export const RL_SKETCH = { "ratelimit-limit": "5", "ratelimit-remaining": "4" };
export const RL_VECTOR = {
  "ratelimit-limit": "30",
  "ratelimit-remaining": "29",
};

/**
 * Reads a multipart upload body by hand. jsdom's File is not undici's File, so
 * `request.formData()` throws when the body comes from a jsdom XHR.
 */
export async function readUploadForm(
  request: Request,
): Promise<{ filename: string | null; declared_kind: string | null }> {
  const text = await request.text();
  const part = (name: string) =>
    new RegExp(
      `name="${name}"(?:; filename="([^"]*)")?\\r\\n(?:[^\\r\\n]+\\r\\n)*\\r\\n([\\s\\S]*?)\\r\\n--`,
    ).exec(text);
  const file = part("file");
  const kind = part("declared_kind");
  return {
    filename: file ? (file[1] ?? "") : null,
    declared_kind: kind ? (kind[2] ?? null) : null,
  };
}

const idempotency = new Map<
  string,
  { kind: string; body: string; jobId: string }
>();
export function resetMockState() {
  idempotency.clear();
}

/** Known job ids -> bodies served by default. */
const jobs: Record<string, unknown> = {
  [sketchQueued.id]: sketchSucceeded,
  [vectorQueued.id]: vectorSucceeded,
};
export const JOB_IDS = { sketch: sketchQueued.id, vector: vectorQueued.id };

export const handlers: RequestHandler[] = [
  http.get(`${API}/v1/config`, () => HttpResponse.json(config)),

  http.post(`${API}/v1/uploads`, async ({ request }) => {
    const { filename, declared_kind: kind } = await readUploadForm(request);
    if (filename === null) {
      return problemResponse("validation_error", RL_UPLOAD, {
        errors: [
          { loc: ["body", "file"], msg: "Field required", type: "missing" },
        ],
      });
    }
    if (kind !== "flat_sketch" && kind !== "photo") {
      return problemResponse("validation_error", RL_UPLOAD, {
        errors: [
          {
            loc: ["body", "declared_kind"],
            msg: "Input should be 'flat_sketch' or 'photo'",
            type: "enum",
          },
        ],
      });
    }
    const body = {
      ...upload201,
      declared_kind: kind,
      detected_kind: kind,
      suggested_flow: kind === "photo" ? "sketch" : "vector",
    };
    return HttpResponse.json(body, { status: 201, headers: RL_UPLOAD });
  }),

  http.get(`${API}/v1/uploads/:id`, ({ params }) =>
    params.id === upload201.id
      ? HttpResponse.json(upload201, { headers: RL_READ })
      : problemResponse("not_found", RL_READ, { detail: "Upload not found" }),
  ),

  http.post(`${API}/v1/sketch-jobs`, async ({ request }) => {
    const raw = await request.text();
    const body = JSON.parse(raw) as { upload_id: string; styles?: string[] };
    const key = request.headers.get("idempotency-key");
    if (key) {
      const prev = idempotency.get(key);
      if (prev && (prev.kind !== "sketch" || prev.body !== raw)) {
        return problemResponse("idempotency_conflict");
      }
    }
    const styles = body.styles ?? [];
    if (
      !styles.length ||
      styles.length > 3 ||
      new Set(styles).size !== styles.length
    ) {
      return problemResponse(
        "validation_error",
        {},
        {
          errors: [
            {
              loc: ["body", "styles"],
              msg: "List should have 1 to 3 unique items",
              type: "too_short",
            },
          ],
        },
      );
    }
    if (key)
      idempotency.set(key, {
        kind: "sketch",
        body: raw,
        jobId: sketchQueued.id,
      });
    return HttpResponse.json(sketchQueued, {
      status: 202,
      headers: { location: `/v1/jobs/${sketchQueued.id}`, ...RL_SKETCH },
    });
  }),

  http.post(`${API}/v1/vector-jobs`, async ({ request }) => {
    const raw = await request.text();
    const body = JSON.parse(raw) as { options?: Record<string, unknown> };
    const key = request.headers.get("idempotency-key");
    if (key) {
      const prev = idempotency.get(key);
      if (prev && (prev.kind !== "vector" || prev.body !== raw)) {
        return problemResponse("idempotency_conflict");
      }
    }
    if (body.options && "outer_line_fill" in body.options) {
      return problemResponse(
        "validation_error",
        {},
        {
          errors: [
            {
              loc: ["body", "options", "outer_line_fill"],
              msg: "Extra inputs are not permitted",
              type: "extra_forbidden",
            },
          ],
        },
      );
    }
    if (key)
      idempotency.set(key, {
        kind: "vector",
        body: raw,
        jobId: vectorQueued.id,
      });
    return HttpResponse.json(vectorQueued, {
      status: 202,
      headers: { location: `/v1/jobs/${vectorQueued.id}`, ...RL_VECTOR },
    });
  }),

  http.get(`${API}/v1/jobs`, ({ request }) =>
    /^[A-Za-z0-9_-]{22,64}$/.test(request.headers.get("x-client-id") ?? "")
      ? HttpResponse.json(
          { items: [], next_cursor: null },
          { headers: RL_READ },
        )
      : problemResponse("validation_error", RL_READ, {
          errors: [
            {
              loc: ["header", "X-Client-Id"],
              msg: "Field required",
              type: "missing",
            },
          ],
        }),
  ),

  http.get(`${API}/v1/jobs/:id`, ({ params }) => {
    const body = jobs[String(params.id)];
    return body
      ? HttpResponse.json(body, { headers: RL_READ })
      : problemResponse("not_found", RL_READ);
  }),

  http.post(`${API}/v1/jobs/:id/cancel`, ({ params }) => {
    const j = jobs[String(params.id)] as { status: string } | undefined;
    if (!j) return problemResponse("not_found");
    if (j.status !== "queued" && j.status !== "running")
      return problemResponse("invalid_state");
    return HttpResponse.json(jobCanceled, { status: 202 });
  }),

  http.get(`${API}/v1/sketch-options/:id`, () =>
    HttpResponse.json(sketchOption),
  ),

  http.get(
    `${API}/v1/jobs/:id/files/:fmt`,
    () =>
      new HttpResponse(null, {
        status: 302,
        headers: {
          location: "https://storage.example.r2.dev/flat2vector/results/file",
        },
      }),
  ),
];

/** Body of a job in a given state, for `server.use(http.get(..., () => jobJson(...)))`. */
export function jobJson(
  body: unknown,
  headers: Record<string, string> = RL_READ,
) {
  return HttpResponse.json(body as Record<string, unknown>, { headers });
}
