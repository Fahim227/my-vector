import { act, fireEvent, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { vi } from "vitest";
import type { JobListItem } from "@/lib/api/types";
import { API, fixtures, problemResponse } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";

export const items = fixtures.jobList.items as JobListItem[];
export const vectors = items.filter((j) => j.type === "vector");
export const [vector, sketch] = items as [JobListItem, JobListItem];
export const running: JobListItem = {
  ...vector,
  id: "job_running",
  status: "running",
  stage: "ink",
  progress: 30,
  files: null,
};

export type Reply = (q: URLSearchParams) => Response;
export const page = (list: JobListItem[], next: string | null = null) =>
  HttpResponse.json({ items: list, next_cursor: next });
export const limited = (seconds: string) =>
  problemResponse("rate_limited", { "retry-after": seconds });

/** Splits GET /v1/jobs into the running and the history request. */
export function mockJobs(
  opts: { active?: Reply; history?: Reply },
  path = "/v1/jobs",
) {
  const calls = {
    active: [] as URLSearchParams[],
    history: [] as URLSearchParams[],
    clientId: "",
  };
  server.use(
    http.get(`${API}${path}`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      calls.clientId = request.headers.get("x-client-id") ?? "";
      const kind = q.getAll("status").includes("queued") ? "active" : "history";
      calls[kind].push(q);
      return (opts[kind] ?? (() => page([])))(q) as never;
    }),
  );
  return calls;
}

export const section = (name: string) =>
  within(screen.getByRole("region", { name }));
export const click = (role: string, name: string) =>
  fireEvent.click(screen.getByRole(role, { name }));
export const chip = (group: string, name: string) =>
  fireEvent.click(
    within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", {
      name,
    }),
  );
export const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
