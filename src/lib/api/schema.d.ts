// TEMPORARY: hand-written from prototype mocks; replace with npm run api:types
export interface paths {
  "/v1/config": {
    get: operations["get_config"];
  };
  "/v1/uploads": {
    post: operations["create_upload"];
  };
  "/v1/uploads/{upload_id}": {
    get: operations["get_upload"];
  };
  "/v1/sketch-jobs": {
    post: operations["create_sketch_job"];
  };
  "/v1/vector-jobs": {
    post: operations["create_vector_job"];
  };
  "/v1/jobs": {
    get: operations["list_jobs"];
  };
  "/v1/admin/jobs": {
    get: operations["list_admin_jobs"];
  };
  "/v1/jobs/{job_id}": {
    get: operations["get_job"];
  };
  "/v1/jobs/{job_id}/cancel": {
    post: operations["cancel_job"];
  };
  "/v1/sketch-options/{option_id}": {
    get: operations["get_sketch_option"];
  };
}

export interface components {
  schemas: {
    Format: "svg" | "pdf" | "eps" | "png" | "zip";
    SketchStyle: "technical" | "clean" | "bold";
    DeclaredKind: "flat_sketch" | "photo";
    JobStatus: "queued" | "running" | "succeeded" | "failed" | "canceled";
    VectorOptions: {
      detect_stitching: boolean;
      separate_hardware: boolean;
      keep_line_weights: boolean;
      formats: components["schemas"]["Format"][];
    };
    VectorOptionsInput: {
      detect_stitching?: boolean;
      separate_hardware?: boolean;
      keep_line_weights?: boolean;
      formats?: components["schemas"]["Format"][];
    };
    Config: {
      vector_options: {
        defaults: components["schemas"]["VectorOptions"];
        formats: components["schemas"]["Format"][];
      };
      sketch_jobs: {
        enabled: boolean;
        styles: components["schemas"]["SketchStyle"][];
        default_styles: components["schemas"]["SketchStyle"][];
        garment_types: string[];
        default_garment_type: string;
      };
    };
    Upload: {
      id: string;
      filename: string;
      content_type: string;
      size_bytes: number;
      width: number;
      height: number;
      declared_kind: components["schemas"]["DeclaredKind"];
      detected_kind: components["schemas"]["DeclaredKind"] | "unknown";
      kind_confidence: number;
      suggested_flow: "sketch" | "vector";
      preview_url: string;
      expires_at: string;
    };
    SketchOption: {
      id: string;
      style: components["schemas"]["SketchStyle"];
      width: number;
      height: number;
      image_url: string;
      job_id?: string;
      created_at?: string;
    };
    SketchResult: {
      options: components["schemas"]["SketchOption"][];
      failed_styles: components["schemas"]["SketchStyle"][];
    };
    VectorResult: {
      files: { [key in components["schemas"]["Format"]]?: string };
      garments: number | null;
      layers: { name: string; paths: number }[];
      accuracy: { line_f1: number | null } | null;
    };
    Job: {
      id: string;
      events_url: string;
      type: "sketch" | "vector";
      status: components["schemas"]["JobStatus"];
      stage: string | null;
      progress: number;
      created_at: string;
      finished_at: string | null;
      expires_at?: string;
      result:
        | components["schemas"]["SketchResult"]
        | components["schemas"]["VectorResult"]
        | null;
      error: {
        code: string;
        detail: string | null;
        /** The step the job was in when it failed; null if it failed before any stage was saved. */
        stage: string | null;
      } | null;
    };
    JobListItem: {
      id: string;
      url: string;
      events_url: string;
      type: "sketch" | "vector";
      status: components["schemas"]["JobStatus"];
      stage: string | null;
      progress: number;
      created_at: string;
      started_at: string | null;
      finished_at: string | null;
      expires_at: string;
      source: {
        type: "upload" | "sketch_option";
        upload_id: string;
        sketch_option_id: string | null;
      };
      files: { [key in components["schemas"]["Format"]]?: string } | null;
      sketch_options: number | null;
      error: {
        code: string;
        detail: string | null;
        stage: string | null;
      } | null;
    };
    JobList: {
      items: components["schemas"]["JobListItem"][];
      next_cursor: string | null;
    };
    VectorSource:
      | { type: "upload"; upload_id: string }
      | { type: "sketch_option"; sketch_option_id: string };
    SketchJobCreate: {
      upload_id: string;
      garment_type: string;
      styles: components["schemas"]["SketchStyle"][];
    };
    VectorJobCreate: {
      source: components["schemas"]["VectorSource"];
      options?: components["schemas"]["VectorOptionsInput"];
    };
    Problem: {
      type?: string;
      title?: string;
      status?: number;
      code?: string;
      detail?: string | null;
      request_id?: string;
      errors?: { loc: (string | number)[]; msg: string; type: string }[];
    };
  };
}

type JsonOk<T> = {
  headers: { [name: string]: unknown };
  content: { "application/json": T };
};
type ProblemResponse = {
  headers: { [name: string]: unknown };
  content: { "application/problem+json": components["schemas"]["Problem"] };
};

export interface operations {
  get_config: {
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    requestBody?: never;
    responses: { 200: JsonOk<components["schemas"]["Config"]> };
  };
  create_upload: {
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    requestBody: {
      content: {
        "multipart/form-data": {
          file: string;
          declared_kind: components["schemas"]["DeclaredKind"];
        };
      };
    };
    responses: {
      201: JsonOk<components["schemas"]["Upload"]>;
      default: ProblemResponse;
    };
  };
  get_upload: {
    parameters: {
      query?: never;
      header?: never;
      path: { upload_id: string };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: JsonOk<components["schemas"]["Upload"]>;
      default: ProblemResponse;
    };
  };
  create_sketch_job: {
    parameters: {
      query?: never;
      header?: { "Idempotency-Key"?: string; "X-Client-Id"?: string };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: { "application/json": components["schemas"]["SketchJobCreate"] };
    };
    responses: {
      202: JsonOk<components["schemas"]["Job"]>;
      default: ProblemResponse;
    };
  };
  create_vector_job: {
    parameters: {
      query?: never;
      header?: { "Idempotency-Key"?: string; "X-Client-Id"?: string };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: { "application/json": components["schemas"]["VectorJobCreate"] };
    };
    responses: {
      202: JsonOk<components["schemas"]["Job"]>;
      default: ProblemResponse;
    };
  };
  list_jobs: {
    parameters: {
      query?: {
        status?: components["schemas"]["JobStatus"][];
        type?: "sketch" | "vector";
        created_after?: string;
        created_before?: string;
        limit?: number;
        cursor?: string;
      };
      header: { "X-Client-Id": string };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: JsonOk<components["schemas"]["JobList"]>;
      default: ProblemResponse;
    };
  };
  list_admin_jobs: {
    parameters: {
      query?: operations["list_jobs"]["parameters"]["query"];
      header: { Authorization: string };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: JsonOk<components["schemas"]["JobList"]>;
      default: ProblemResponse;
    };
  };
  get_job: {
    parameters: {
      query?: never;
      header?: never;
      path: { job_id: string };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: JsonOk<components["schemas"]["Job"]>;
      default: ProblemResponse;
    };
  };
  cancel_job: {
    parameters: {
      query?: never;
      header?: never;
      path: { job_id: string };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      202: JsonOk<components["schemas"]["Job"]>;
      default: ProblemResponse;
    };
  };
  get_sketch_option: {
    parameters: {
      query?: never;
      header?: never;
      path: { option_id: string };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: JsonOk<components["schemas"]["SketchOption"]>;
      default: ProblemResponse;
    };
  };
}
