import { newIdempotencyKey } from "./idempotency";

const KEY = "f2v:clientId";
const VALID = /^[A-Za-z0-9_-]{22,64}$/;

/** Used only while storage is unavailable, so one page load keeps one id. */
let memoryId: string | null = null;

/**
 * Anonymous id of this browser. Anyone who has it can list this browser's jobs:
 * never log it or put it in a URL or a query key.
 */
export function getClientId(): string {
  if (typeof window === "undefined") {
    throw new Error("getClientId is browser only");
  }
  try {
    const stored = window.localStorage.getItem(KEY);
    if (stored && VALID.test(stored)) return stored;
  } catch {
    /* storage unavailable */
  }
  // A random UUID; also works on non-secure (LAN http) origins.
  const id = memoryId ?? newIdempotencyKey();
  try {
    window.localStorage.setItem(KEY, id);
    memoryId = null;
  } catch {
    memoryId = id;
  }
  return id;
}
