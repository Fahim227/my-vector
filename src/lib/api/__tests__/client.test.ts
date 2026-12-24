import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import {
  createSketchJob,
  createVectorJob,
  getConfig,
  getJob,
  listJobs,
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

  describe("client id", () => {
    const sketch = {
      upload_id: "upl_1",
      garment_type: "auto",
      styles: ["technical" as const],
    };
    const vector = { source: { type: "upload" as const, upload_id: "upl_1" } };

    function record() {
      const seen: Request[] = [];
      const listener = ({ request }: { request: Request }) => {
        seen.push(request);
      };
      server.events.on("request:start", listener);
      return {
        seen,
        stop: () => server.events.removeListener("request:start", listener),
      };
    }

    it("sends one id on both creates and the list, and on nothing else", async () => {
      const { seen, stop } = record();
      await createSketchJob(sketch, "k1");
      await createVectorJob(vector, "k2");
      await listJobs();
      await getJob(fixtures.vectorQueued.id);
      stop();
      const ids = seen.map((r) => r.headers.get("x-client-id"));
      expect(ids[0]).toMatch(/^[A-Za-z0-9_-]{22,64}$/);
      expect(ids).toEqual([ids[0], ids[0], ids[0], null]);
      expect(seen.every((r) => !r.url.includes(ids[0]!))).toBe(true);
    });

    it("repeats status and passes the filters and cursor", async () => {
      const { seen, stop } = record();
      await listJobs({
        status: ["queued", "running"],
        type: "vector",
        createdAfter: "2026-12-24T00:00:00Z",
        limit: 5,
        cursor: "abc",
      });
      stop();
      expect([...new URL(seen[0]!.url).searchParams]).toEqual([
        ["status", "queued"],
        ["status", "running"],
        ["type", "vector"],
        ["created_after", "2026-12-24T00:00:00Z"],
        ["limit", "5"],
        ["cursor", "abc"],
      ]);
    });

    it("still creates jobs when localStorage is blocked", async () => {
      const blocked = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
      try {
        const r = await createVectorJob(vector, "k3");
        expect(r.data.id).toBe(fixtures.vectorQueued.id);
      } finally {
        vi.restoreAllMocks();
      }
    });
  });
});
