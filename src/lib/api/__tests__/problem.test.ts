import { describe, expect, it } from "vitest";
import { ApiProblem, isApiProblem, toApiProblem } from "@/lib/api/problem";
import { fixtures } from "@/test/msw/handlers";

const H = (o: Record<string, string> = {}) => new Headers(o);

describe("toApiProblem", () => {
  it.each(Object.entries(fixtures.problems))("parses code %s", (code, body) => {
    const p = toApiProblem(body.status, body, H(), "web_sent");
    expect(p.code).toBe(code);
    expect(p.status).toBe(body.status);
    expect(p.detail).toBe(body.detail);
    expect(p.requestId).toBe(body.request_id);
  });

  it("keeps validation errors", () => {
    const p = toApiProblem(422, fixtures.problems.validation_error, H(), "x");
    expect(p.errors?.[0]?.loc).toEqual(["body", "source"]);
  });

  it("prefers body request id, then response header, then the sent id", () => {
    expect(
      toApiProblem(
        500,
        { code: "internal_error", request_id: "req_body" },
        H({ "x-request-id": "req_hdr" }),
        "web_s",
      ).requestId,
    ).toBe("req_body");
    expect(
      toApiProblem(
        500,
        { code: "internal_error" },
        H({ "x-request-id": "req_hdr" }),
        "web_s",
      ).requestId,
    ).toBe("req_hdr");
    expect(toApiProblem(500, "oops", H(), "web_s").requestId).toBe("web_s");
  });

  it("parses Retry-After in seconds and ignores other values", () => {
    expect(
      toApiProblem(
        429,
        fixtures.problems.rate_limited,
        H({ "retry-after": "11520" }),
        "x",
      ).retryAfter,
    ).toBe(11520);
    expect(
      toApiProblem(
        429,
        {},
        H({ "retry-after": "Wed, 21 Oct 2026 07:28:00 GMT" }),
        "x",
      ).retryAfter,
    ).toBeUndefined();
    expect(toApiProblem(429, {}, H(), "x").retryAfter).toBeUndefined();
  });

  it.each([
    [400, "invalid_image"],
    [401, "unauthorized"],
    [404, "not_found"],
    [409, "invalid_state"],
    [413, "file_too_large"],
    [415, "unsupported_media_type"],
    [422, "validation_error"],
    [429, "rate_limited"],
    [503, "service_unavailable"],
    [500, "internal_error"],
    [502, "internal_error"],
  ])(
    "falls back to a code from status %i for non-JSON bodies",
    (status, code) => {
      expect(
        toApiProblem(status, "<html>bad gateway</html>", H(), "x").code,
      ).toBe(code);
    },
  );

  it("falls back to the status for unknown codes", () => {
    expect(toApiProblem(404, { code: "something_new" }, H(), "x").code).toBe(
      "not_found",
    );
  });

  it("builds a network problem", () => {
    const p = ApiProblem.network("web_abc");
    expect(p.code).toBe("network");
    expect(p.status).toBe(0);
    expect(p.requestId).toBe("web_abc");
    expect(isApiProblem(p)).toBe(true);
    expect(isApiProblem(new Error("x"))).toBe(false);
  });
});
