import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { API, problemResponse } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { GET } from "../route";

const get = (query = "") => GET(new Request(`http://web.test/jobs${query}`));

describe("admin jobs route", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("answers admin_key_missing without calling the API when no key is set", async () => {
    vi.stubEnv("ADMIN_API_KEY", "");
    const res = await get();
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: "admin_key_missing" });
  });

  it("adds the key and forwards only the known parameters", async () => {
    vi.stubEnv("ADMIN_API_KEY", "secret-key");
    let seen: Request | undefined;
    server.use(
      http.get(`${API}/v1/admin/jobs`, ({ request }) => {
        seen = request;
        return HttpResponse.json({ items: [], next_cursor: null });
      }),
    );
    const res = await get("?status=queued&status=running&limit=5&other=1");
    expect(seen?.headers.get("authorization")).toBe("Bearer secret-key");
    expect(new URL(seen!.url).search).toBe(
      "?status=queued&status=running&limit=5",
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({ items: [], next_cursor: null });
    expect(body + JSON.stringify([...res.headers])).not.toContain("secret-key");
  });

  it("passes API errors through with Retry-After", async () => {
    vi.stubEnv("ADMIN_API_KEY", "secret-key");
    server.use(
      http.get(`${API}/v1/admin/jobs`, () =>
        problemResponse("rate_limited", { "retry-after": "9" }),
      ),
    );
    const res = await get();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("9");
    expect(await res.json()).toMatchObject({ code: "rate_limited" });
  });

  it("answers 503 when the API can't be reached", async () => {
    vi.stubEnv("ADMIN_API_KEY", "secret-key");
    server.use(http.get(`${API}/v1/admin/jobs`, () => HttpResponse.error()));
    const res = await get();
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "service_unavailable" });
  });
});
