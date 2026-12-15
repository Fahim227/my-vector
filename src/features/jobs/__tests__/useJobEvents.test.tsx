import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { http } from "msw";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useJob, useJobEvents } from "@/features/jobs";
import type { Job, JobEvent } from "@/lib/api/types";
import { FakeEventSource } from "@/test/fakeEventSource";
import { API, fixtures, jobJson, problemResponse } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { makeTestClient } from "@/test/renderWithProviders";

const ID = fixtures.vectorQueued.id;

const ev = (seq: number, patch: Partial<JobEvent> = {}): JobEvent => ({
  seq,
  type: "progress",
  status: "running",
  stage: "ink",
  progress: 5,
  message: null,
  job_url: `/v1/jobs/${ID}`,
  ...patch,
});

function setup(opts: { seed?: Job } = {}) {
  const client = makeTestClient();
  if (opts.seed) client.setQueryData(["job", ID], opts.seed);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(
    () => {
      const events = useJobEvents(ID);
      const job = useJob(ID, {
        pollMs: events.mode === "polling" ? 100 : false,
      });
      const qc = useQueryClient();
      return { events, job, qc };
    },
    { wrapper },
  );
  const es = () =>
    FakeEventSource.instances[FakeEventSource.instances.length - 1]!;
  return { client, hook, es };
}

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(document, "visibilityState", {
    value: "visible",
    configurable: true,
  });
});

describe("useJobEvents", () => {
  it("opens the stream on the events URL and listens to the four named events only", () => {
    const { es } = setup();
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(es().url).toBe(`http://api.test/v1/jobs/${ID}/events`);
    expect(es().listenerTypes().sort()).toEqual([
      "canceled",
      "completed",
      "failed",
      "progress",
    ]);
    expect(es().onmessage).toBeNull();
  });

  it("does not open a stream when the cache already holds a terminal job", () => {
    const { hook } = setup({ seed: fixtures.vectorSucceeded as Job });
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(hook.result.current.events.isTerminal).toBe(true);
  });

  it("keeps the highest seq, ignores older events and never lowers progress", async () => {
    const { hook, es } = setup();
    await waitFor(() => expect(hook.result.current.job.data).toBeDefined());
    act(() =>
      es().emit("progress", ev(1, { progress: 15, stage: "centre_lines" })),
    );
    act(() => es().emit("progress", ev(0, { progress: 5 }))); // older: ignored
    expect(hook.result.current.events.event?.seq).toBe(1);
    act(() =>
      es().emit("progress", ev(2, { progress: 10, stage: "centre_lines" })),
    ); // lower value
    expect(hook.result.current.events.event?.progress).toBe(15);
    act(() => es().emit("progress", ev(2, { progress: 99 }))); // duplicate seq
    expect(hook.result.current.events.event?.progress).toBe(15);
    act(() =>
      es().emit("progress", ev(3, { progress: 35, stage: "stitching" })),
    );
    expect(hook.result.current.events.event?.progress).toBe(35);
  });

  it("mirrors stage and progress into the job cache", async () => {
    const { hook, es, client } = setup({ seed: fixtures.vectorQueued as Job });
    act(() =>
      es().emit("progress", ev(1, { progress: 35, stage: "stitching" })),
    );
    const cached = client.getQueryData<Job>(["job", ID]);
    expect(cached).toMatchObject({
      status: "running",
      stage: "stitching",
      progress: 35,
    });
    expect(hook.result.current.events.mode).toBe("sse");
  });

  it("closes on a terminal event and refetches the job body", async () => {
    let gets = 0;
    let ended = false;
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => {
        gets++;
        return jobJson(
          ended ? fixtures.vectorSucceeded : fixtures.vectorRunning,
        );
      }),
    );
    const { hook, es } = setup();
    await waitFor(() =>
      expect(hook.result.current.job.data?.status).toBe("running"),
    );
    const before = gets;
    ended = true;
    act(() =>
      es().emit(
        "completed",
        ev(5, {
          type: "completed",
          status: "succeeded",
          stage: "done",
          progress: 100,
        }),
      ),
    );
    expect(es().readyState).toBe(2);
    expect(hook.result.current.events.isTerminal).toBe(true);
    await waitFor(() =>
      expect(hook.result.current.job.data?.status).toBe("succeeded"),
    );
    expect(gets).toBe(before + 1);
  });

  it("falls back to polling after 3 consecutive errors without an event", async () => {
    const { hook, es } = setup();
    act(() => es().fail(0));
    act(() => es().fail(0));
    expect(hook.result.current.events.mode).toBe("sse");
    act(() => es().fail(0));
    expect(hook.result.current.events.mode).toBe("polling");
    expect(es().readyState).toBe(2);
    await waitFor(() => expect(hook.result.current.job.data).toBeDefined());
    expect(hook.result.current.events.event?.seq).toBe(-1);
    expect(FakeEventSource.instances).toHaveLength(1); // SSE is not retried
  });

  it("resets the error count when an event arrives", () => {
    const { hook, es } = setup();
    act(() => es().fail(0));
    act(() => es().fail(0));
    act(() => es().emit("progress", ev(1)));
    act(() => es().fail(0));
    act(() => es().fail(0));
    expect(hook.result.current.events.mode).toBe("sse");
  });

  it("goes to polling at once when the stream is CLOSED (non-200)", () => {
    const { hook, es } = setup();
    act(() => es().fail(2));
    expect(hook.result.current.events.mode).toBe("polling");
  });

  it("polls until terminal then stops", async () => {
    let gets = 0;
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => {
        gets++;
        return jobJson(
          gets < 3 ? fixtures.vectorRunning : fixtures.vectorSucceeded,
        );
      }),
    );
    const { hook, es } = setup();
    act(() => es().fail(2));
    await waitFor(
      () => expect(hook.result.current.job.data?.status).toBe("succeeded"),
      { timeout: 3000 },
    );
    const n = gets;
    await new Promise((r) => setTimeout(r, 350));
    expect(gets).toBe(n);
  });

  it("honours Retry-After when a poll is rate limited", async () => {
    const times: number[] = [];
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => {
        times.push(Date.now());
        return times.length === 2
          ? problemResponse("rate_limited", { "retry-after": "1" })
          : jobJson(fixtures.vectorRunning);
      }),
    );
    const { hook, es } = setup();
    await waitFor(() => expect(times.length).toBe(1));
    act(() => es().fail(2));
    await waitFor(() => expect(times.length).toBeGreaterThanOrEqual(3), {
      timeout: 4000,
    });
    expect(times[2]! - times[1]!).toBeGreaterThanOrEqual(900);
    expect(hook.result.current.events.mode).toBe("polling");
  }, 8000);

  it("closes the stream after 5 hidden minutes and reopens on visible", () => {
    vi.useFakeTimers();
    const { es } = setup();
    const first = es();
    act(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "hidden",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => void vi.advanceTimersByTime(4 * 60_000));
    expect(first.readyState).toBe(1);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(first.readyState).toBe(2);
    act(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "visible",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(es().readyState).toBe(1);
  });

  it("does not reopen after a short hide", () => {
    vi.useFakeTimers();
    setup();
    act(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "hidden",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => void vi.advanceTimersByTime(60_000));
    act(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "visible",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(FakeEventSource.instances[0]?.readyState).toBe(1);
  });

  it("closes the stream on unmount", () => {
    const { hook, es } = setup();
    const source = es();
    hook.unmount();
    expect(source.readyState).toBe(2);
  });
});
