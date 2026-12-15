import { isApiProblem } from "./problem";

export function newIdempotencyKey(): string {
  // randomUUID exists only in secure contexts (HTTPS or localhost); opening the
  // dev server by LAN/Tailscale IP over http needs the getRandomValues fallback.
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; // version 4
  b[8] = (b[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Runs `run(key)`; on an idempotency_conflict runs it once more with a new key. */
export async function withIdempotencyRetry<T>(
  run: (key: string) => Promise<T>,
  key: string,
): Promise<T> {
  try {
    return await run(key);
  } catch (e) {
    if (isApiProblem(e) && e.code === "idempotency_conflict") {
      return run(newIdempotencyKey());
    }
    throw e;
  }
}
