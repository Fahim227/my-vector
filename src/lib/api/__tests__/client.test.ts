import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import {
  createSketchJob,
  getConfig,
  getJob,
  newRequestId,
} from "@/lib/api/client";
import { API, fixtures, problemResponse } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";

describe("client", () => {
  it("generates request ids that match the API pattern", () => {
    for (let i = 0; i < 20; i++) {
      const id = newRequestId();
      expect(id).toMatch(/^web_[0-9A-Za-z]{22}$/);
      expect(id).toMatch(/^[A-Za-z0-9._:-]{1,128}$/);
    }
  });

  it("sends X-Request-Id and Idempotency-Key and reads rate-limit headers", async () => {
    let headers: Headers | undefined;
    server.use(
      http.post(`${API}/v1/sketch-jobs`, ({ request }) => {
        headers = request.headers;
        return HttpResponse.json(fixtures.sketchQueued, {
          status: 202,
          headers: { "ratelimit-limit": "5", "ratelimit-remaining": "4" },
        });
      }),
    );
    const r = await createSketchJob(
      { upload_id: "upl_1", garment_type: "auto", styles: ["technical"] },
      "key-1",
    );
    expect(headers?.get("idempotency-key")).toBe("key-1");
    expect(headers?.get("x-request-id")).toMatch(/^web_/);
    expect(r.rateLimit).toEqual({ limit: 5, remaining: 4, retryAfter: null });
    expect(r.data.id).toBe(fixtures.sketchQueued.id);
  });

  it("returns config data", async () => {
    expect((await getConfig()).sketch_jobs.enabled).toBe(true);
  });

  it("throws an ApiProblem with Retry-After on 429", async () => {
    server.use(
      http.get(`${API}/v1/jobs/:id`, () =>
        problemResponse("rate_limited", { "retry-after": "7" }),
      ),
    );
    await expect(getJob("job_x")).rejects.toMatchObject({
      code: "rate_limited",
      retryAfter: 7,
    });
  });

  it("throws code not_found on 404", async () => {
    await expect(getJob("job_missing")).rejects.toMatchObject({
      code: "not_found",
      status: 404,
    });
  });

  it("maps a failed fetch to a network problem", async () => {
    server.use(http.get(`${API}/v1/config`, () => HttpResponse.error()));
    await expect(getConfig()).rejects.toMatchObject({
      code: "network",
      status: 0,
    });
  });
});
