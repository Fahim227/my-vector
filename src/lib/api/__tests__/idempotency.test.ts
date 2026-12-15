import { describe, expect, it, vi } from "vitest";
import { newIdempotencyKey, withIdempotencyRetry } from "@/lib/api/idempotency";
import { ApiProblem } from "@/lib/api/problem";

const conflict = () =>
  new ApiProblem({ status: 409, code: "idempotency_conflict" });

describe("idempotency", () => {
  it("creates a fresh UUID per call", () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
    expect(newIdempotencyKey()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("falls back to getRandomValues when randomUUID is missing (insecure context)", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: crypto.getRandomValues.bind(crypto),
    });
    try {
      const key = newIdempotencyKey();
      expect(key).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(newIdempotencyKey()).not.toBe(key);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("runs once on success with the given key", async () => {
    const run = vi.fn().mockResolvedValue("ok");
    await expect(withIdempotencyRetry(run, "k1")).resolves.toBe("ok");
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("k1");
  });

  it("retries once with a new key on idempotency_conflict", async () => {
    const run = vi
      .fn()
      .mockRejectedValueOnce(conflict())
      .mockResolvedValueOnce("ok");
    await expect(withIdempotencyRetry(run, "k1")).resolves.toBe("ok");
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1]?.[0]).not.toBe("k1");
  });

  it("rethrows a second conflict", async () => {
    const run = vi.fn().mockRejectedValue(conflict());
    await expect(withIdempotencyRetry(run, "k1")).rejects.toMatchObject({
      code: "idempotency_conflict",
    });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("does not retry other errors", async () => {
    const run = vi.fn().mockRejectedValue(ApiProblem.network("r"));
    await expect(withIdempotencyRetry(run, "k1")).rejects.toMatchObject({
      code: "network",
    });
    expect(run).toHaveBeenCalledTimes(1);
  });
});
