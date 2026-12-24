import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "f2v:clientId";
const VALID = /^[A-Za-z0-9_-]{22,64}$/;

async function load() {
  vi.resetModules();
  return (await import("@/lib/api/clientId")).getClientId;
}

describe("getClientId", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("creates, stores and reuses a valid id", async () => {
    const id = (await load())();
    expect(id).toMatch(VALID);
    expect(window.localStorage.getItem(KEY)).toBe(id);
    expect((await load())()).toBe(id);
  });

  it("replaces a malformed stored id", async () => {
    window.localStorage.setItem(KEY, "too short!");
    const id = (await load())();
    expect(id).toMatch(VALID);
    expect(window.localStorage.getItem(KEY)).toBe(id);
  });

  it("works without crypto.randomUUID", async () => {
    vi.stubGlobal("crypto", {
      getRandomValues: crypto.getRandomValues.bind(crypto),
    });
    expect((await load())()).toMatch(VALID);
  });

  it("keeps one id in memory when storage throws", async () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    const getClientId = await load();
    const id = getClientId();
    expect(id).toMatch(VALID);
    expect(getClientId()).toBe(id);
  });
});
