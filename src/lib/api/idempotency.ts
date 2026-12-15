import { isApiProblem } from "./problem";

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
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
