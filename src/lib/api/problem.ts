export type ProblemCode =
  | "invalid_image"
  | "invalid_cursor"
  | "unauthorized"
  /** Our own route: ADMIN_API_KEY is not set on the web server. */
  | "admin_key_missing"
  | "file_too_large"
  | "unsupported_media_type"
  | "validation_error"
  | "not_found"
  | "invalid_state"
  | "idempotency_conflict"
  | "rate_limited"
  | "ai_budget_exhausted"
  | "ai_disabled"
  | "service_unavailable"
  | "internal_error"
  | "network";

const KNOWN_CODES: readonly string[] = [
  "invalid_image",
  "invalid_cursor",
  "unauthorized",
  "admin_key_missing",
  "file_too_large",
  "unsupported_media_type",
  "validation_error",
  "not_found",
  "invalid_state",
  "idempotency_conflict",
  "rate_limited",
  "ai_budget_exhausted",
  "ai_disabled",
  "service_unavailable",
  "internal_error",
];

const CODE_BY_STATUS: Record<number, ProblemCode> = {
  400: "invalid_image",
  401: "unauthorized",
  404: "not_found",
  409: "invalid_state",
  413: "file_too_large",
  415: "unsupported_media_type",
  422: "validation_error",
  429: "rate_limited",
  503: "service_unavailable",
};

export interface ProblemFieldError {
  loc: (string | number)[];
  msg: string;
  type: string;
}

export class ApiProblem extends Error {
  status: number;
  code: ProblemCode;
  title: string;
  detail: string | null;
  requestId: string | null;
  retryAfter?: number;
  errors?: ProblemFieldError[];

  constructor(init: {
    status: number;
    code: ProblemCode;
    title?: string;
    detail?: string | null;
    requestId?: string | null;
    retryAfter?: number;
    errors?: ProblemFieldError[];
  }) {
    super(init.detail ?? init.title ?? init.code);
    this.name = "ApiProblem";
    this.status = init.status;
    this.code = init.code;
    this.title = init.title ?? "";
    this.detail = init.detail ?? null;
    this.requestId = init.requestId ?? null;
    this.retryAfter = init.retryAfter;
    this.errors = init.errors;
  }

  static network(requestId: string): ApiProblem {
    return new ApiProblem({
      status: 0,
      code: "network",
      title: "Network error",
      detail: null,
      requestId,
    });
  }
}

export function isApiProblem(e: unknown): e is ApiProblem {
  return e instanceof ApiProblem;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseRetryAfter(headers: Headers): number | undefined {
  const raw = headers.get("retry-after");
  if (raw === null || !/^\d+$/.test(raw.trim())) return undefined;
  return Number(raw.trim());
}

export function toApiProblem(
  status: number,
  body: unknown,
  headers: Headers,
  sentRequestId: string,
): ApiProblem {
  const b = isRecord(body) ? body : {};
  const code: ProblemCode =
    typeof b.code === "string" && KNOWN_CODES.includes(b.code)
      ? (b.code as ProblemCode)
      : (CODE_BY_STATUS[status] ?? "internal_error");
  const requestId =
    (typeof b.request_id === "string" ? b.request_id : null) ??
    headers.get("x-request-id") ??
    sentRequestId;
  return new ApiProblem({
    status,
    code,
    title: typeof b.title === "string" ? b.title : "",
    detail: typeof b.detail === "string" ? b.detail : null,
    requestId,
    retryAfter: parseRetryAfter(headers),
    errors: Array.isArray(b.errors)
      ? (b.errors as ProblemFieldError[])
      : undefined,
  });
}
