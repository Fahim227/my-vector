import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HistoryScreen } from "@/features/history";
import type { JobListItem } from "@/lib/api/types";
import { API, fixtures, problemResponse } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/renderWithProviders";

const items = fixtures.jobList.items as JobListItem[];
const [vector, sketch] = items as [JobListItem, JobListItem];
const running: JobListItem = {
  ...vector,
  id: "job_running",
  status: "running",
  stage: "ink",
  progress: 30,
  files: null,
};

type Reply = (q: URLSearchParams) => Response;
const page = (list: JobListItem[], next: string | null = null) =>
  HttpResponse.json({ items: list, next_cursor: next });
const limited = (seconds: string) =>
  problemResponse("rate_limited", { "retry-after": seconds });

/** Splits GET /v1/jobs into the running and the history request. */
function mockJobs(opts: { active?: Reply; history?: Reply }) {
  const calls = {
    active: [] as URLSearchParams[],
    history: [] as URLSearchParams[],
    clientId: "",
  };
  server.use(
    http.get(`${API}/v1/jobs`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      calls.clientId = request.headers.get("x-client-id") ?? "";
      const kind = q.getAll("status").includes("queued") ? "active" : "history";
      calls[kind].push(q);
      return (opts[kind] ?? (() => page([])))(q) as never;
    }),
  );
  return calls;
}

const section = (name: string) => within(screen.getByRole("region", { name }));
const click = (role: string, name: string) =>
  fireEvent.click(screen.getByRole(role, { name }));
const chip = (group: string, name: string) =>
  fireEvent.click(
    within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", {
      name,
    }),
  );
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

afterEach(() => vi.useRealTimers());

describe("HistoryScreen", () => {
  it("shows links, downloads, sketch count and failure copy", async () => {
    mockJobs({ active: () => page([running]), history: () => page(items) });
    renderWithProviders(<HistoryScreen />);
    const history = section("History");
    expect(
      (await history.findAllByRole("link", { name: "Vector conversion" }))[0],
    ).toHaveProperty("href", `${API}/vectors/${vector.id}`);
    expect(
      history.getAllByRole("link", { name: "AI sketches" })[0],
    ).toHaveProperty("href", `${API}/sketches/${sketch.id}`);
    for (const f of ["svg", "pdf", "eps", "png", "zip"]) {
      expect(
        history.getByRole("link", { name: `Download ${f.toUpperCase()}` }),
      ).toHaveProperty("href", `${API}/v1/jobs/${vector.id}/files/${f}`);
    }
    expect(history.getByText("3 sketches")).toBeTruthy();
    expect(history.getByText(/We couldn't trace this image/)).toBeTruthy();
    expect(screen.queryByText(/internal trace detail/)).toBeNull();
    expect(await section("Running").findByText("Finding the ink")).toBeTruthy();
    expect(screen.getByRole("progressbar")).toHaveProperty(
      "ariaValueNow",
      "30",
    );
  });

  it("shows loading, then the empty states", async () => {
    renderWithProviders(<HistoryScreen />);
    expect(screen.getAllByText("Loading…")).toHaveLength(2);
    expect(await screen.findByText("Nothing is running.")).toBeTruthy();
    expect(await screen.findByText("No finished jobs yet.")).toBeTruthy();
  });

  it("filters: type applies to both lists, status to the history only", async () => {
    const calls = mockJobs({});
    renderWithProviders(<HistoryScreen />);
    await screen.findByText("No finished jobs yet.");
    expect(calls.history[0]!.getAll("status")).toEqual([
      "succeeded",
      "failed",
      "canceled",
    ]);
    chip("Status", "Failed");
    expect(
      await screen.findByText("No jobs match these filters."),
    ).toBeTruthy();
    expect(calls.history.at(-1)!.getAll("status")).toEqual(["failed"]);
    expect(calls.active).toHaveLength(1);
    chip("Type", "Sketches");
    await waitFor(() => expect(calls.active).toHaveLength(2));
    await waitFor(() => expect(calls.history).toHaveLength(3));
    expect(calls.active[1]!.get("type")).toBe("sketch");
    expect(calls.history[2]!.get("type")).toBe("sketch");
    expect(calls.history[2]!.getAll("status")).toEqual(["failed"]);
  });

  it("loads more with the cursor and the same filters", async () => {
    const calls = mockJobs({
      history: (q) => (q.has("cursor") ? page([sketch]) : page([vector], "c1")),
    });
    renderWithProviders(<HistoryScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("3 sketches")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Vector conversion" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(calls.history[1]!.get("cursor")).toBe("c1");
    expect(calls.history[1]!.getAll("status")).toEqual(
      calls.history[0]!.getAll("status"),
    );
  });

  it("starts again from the first page on invalid_cursor", async () => {
    const calls = mockJobs({
      history: (q) =>
        q.has("cursor")
          ? problemResponse("invalid_cursor")
          : page([vector], "bad"),
    });
    renderWithProviders(<HistoryScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() => expect(calls.history).toHaveLength(3));
    expect(calls.history[2]!.has("cursor")).toBe(false);
    expect(
      await screen.findByRole("link", { name: "Vector conversion" }),
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an error and recovers with Retry", async () => {
    let fail = true;
    mockJobs({
      history: () =>
        fail ? problemResponse("service_unavailable") : page([vector]),
    });
    renderWithProviders(<HistoryScreen />);
    expect(
      await screen.findByText("Can't load the job history right now."),
    ).toBeTruthy();
    fail = false;
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(
      await screen.findByRole("link", { name: "Vector conversion" }),
    ).toBeTruthy();
    expect(screen.queryByText("The service is busy")).toBeNull();
  });

  it("disables the buttons during a 429 countdown", async () => {
    mockJobs({
      history: (q) => (q.has("cursor") ? limited("30") : page([vector], "c1")),
    });
    renderWithProviders(<HistoryScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(
      await screen.findByText(/Try again in/, { selector: "span:not(.sr)" }),
    ).toBeTruthy();
    for (const name of ["Load more", "Refresh"])
      expect(screen.getByRole("button", { name })).toHaveProperty(
        "disabled",
        true,
      );
    expect(
      screen.getByRole("link", { name: "Vector conversion" }),
    ).toBeTruthy();
  });

  it("polls every 5 s while a job runs, then stops and refetches history", async () => {
    vi.useFakeTimers();
    let done = false;
    const calls = mockJobs({
      active: () => page(done ? [] : [running]),
      history: () => page(done ? [{ ...vector, id: running.id }] : []),
    });
    renderWithProviders(<HistoryScreen />);
    await advance(1000);
    expect(calls.active).toHaveLength(1);
    await advance(3000);
    expect(calls.active).toHaveLength(1);
    await advance(2000);
    expect(calls.active).toHaveLength(2);
    expect(calls.history).toHaveLength(1);
    done = true;
    await advance(6000);
    expect(calls.active).toHaveLength(3);
    expect(calls.history).toHaveLength(2);
    expect(
      section("History").getByText("Finished", { selector: "li *" }),
    ).toBeTruthy();
    expect(screen.getByText("Nothing is running.")).toBeTruthy();
    await advance(30000);
    expect(calls.active).toHaveLength(3);
  });

  it("does not take a type change for a finished job", async () => {
    vi.useFakeTimers();
    const calls = mockJobs({
      active: (q) => page(q.get("type") === "sketch" ? [] : [running]),
    });
    renderWithProviders(<HistoryScreen />);
    await advance(500);
    chip("Type", "Sketches");
    await advance(500);
    expect(calls.active).toHaveLength(2);
    // One per type filter, no extra refetch.
    expect(calls.history).toHaveLength(2);
  });

  it("waits for Retry-After when a poll is rate limited", async () => {
    vi.useFakeTimers();
    let n = 0;
    const calls = mockJobs({
      active: () => (++n === 2 ? limited("20") : page([running])),
    });
    renderWithProviders(<HistoryScreen />);
    await advance(6000);
    expect(calls.active).toHaveLength(2);
    expect(screen.getByText("Live updates are delayed.")).toBeTruthy();
    expect(screen.getByText("Finding the ink")).toBeTruthy();
    await advance(17000);
    expect(calls.active).toHaveLength(2);
    await advance(5000);
    expect(calls.active).toHaveLength(3);
    expect(screen.queryByText("Live updates are delayed.")).toBeNull();
  });

  it("keeps the client id out of the query keys and the page", async () => {
    const calls = mockJobs({ history: () => page(items) });
    const { client, container } = renderWithProviders(<HistoryScreen />);
    await screen.findByText("3 sketches");
    click("button", "Refresh");
    await waitFor(() => expect(calls.history).toHaveLength(2));
    expect(calls.clientId).toHaveLength(36);
    const keys = client
      .getQueryCache()
      .getAll()
      .map((q) => q.queryKey);
    expect(JSON.stringify(keys)).not.toContain(calls.clientId);
    expect(container.innerHTML).not.toContain(calls.clientId);
  });

  describe("all jobs", () => {
    const KEY = "k".repeat(64);

    function mockAdmin(reply: Reply) {
      const seen: {
        auth: string | null;
        clientId: string | null;
        url: string;
      }[] = [];
      server.use(
        http.get(`${API}/v1/admin/jobs`, ({ request }) => {
          seen.push({
            auth: request.headers.get("authorization"),
            clientId: request.headers.get("x-client-id"),
            url: request.url,
          });
          return reply(new URL(request.url).searchParams) as never;
        }),
      );
      return seen;
    }

    /** The web server's own route, which holds the key from .env. */
    function mockServerKey(reply: Reply) {
      const seen: Request[] = [];
      server.use(
        http.get(`${API}/jobs`, ({ request }) => {
          seen.push(request);
          return reply(new URL(request.url).searchParams) as never;
        }),
      );
      return seen;
    }
    const noServerKey = () =>
      HttpResponse.json(
        { status: 404, code: "admin_key_missing" },
        { status: 404 },
      );
    beforeEach(() => void mockServerKey(noServerKey));

    it("opens without asking when the web server has a key", async () => {
      const seen = mockServerKey(() => page(items));
      const direct = mockAdmin(() => page([]));
      renderWithProviders(<HistoryScreen />);
      await screen.findByText("No finished jobs yet.");
      expect(seen).toHaveLength(0);
      chip("Show", "All jobs");
      expect(await screen.findByText("job_canceled000000000000")).toBeTruthy();
      expect(screen.queryByLabelText("Admin key")).toBeNull();
      expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
      expect(seen).toHaveLength(2);
      expect(seen.every((r) => !r.headers.has("authorization"))).toBe(true);
      expect(direct).toHaveLength(0);
    });

    it("asks for a key when the one from .env is rejected", async () => {
      mockServerKey(() => problemResponse("unauthorized"));
      renderWithProviders(<HistoryScreen />);
      chip("Show", "All jobs");
      expect((await screen.findByRole("alert")).textContent).toMatch(
        /ADMIN_API_KEY from .env/,
      );
      expect(screen.getByLabelText("Admin key")).toBeTruthy();
    });

    it("checks the web server again on the next tap", async () => {
      renderWithProviders(<HistoryScreen />);
      chip("Show", "All jobs");
      await screen.findByLabelText("Admin key");
      expect(screen.queryByRole("alert")).toBeNull();
      mockServerKey(() => page(items));
      chip("Show", "This browser");
      chip("Show", "All jobs");
      expect(await screen.findByText("job_canceled000000000000")).toBeTruthy();
    });

    async function unlock() {
      chip("Show", "All jobs");
      fireEvent.change(await screen.findByLabelText("Admin key"), {
        target: { value: ` ${KEY} ` },
      });
      click("button", "Show all jobs");
    }

    it("asks for the key, sends it as a bearer token and shows raw errors", async () => {
      const seen = mockAdmin((q) =>
        page(q.getAll("status").includes("queued") ? [running] : items),
      );
      const { client, container } = renderWithProviders(<HistoryScreen />);
      chip("Show", "All jobs");
      expect(seen).toHaveLength(0);
      await unlock();
      expect(
        await screen.findByText(
          "vectorize_failed · at ink · internal trace detail",
        ),
      ).toBeTruthy();
      expect(await screen.findByText("job_running")).toBeTruthy();
      expect(seen).toHaveLength(2);
      for (const r of seen) {
        expect(r.auth).toBe(`Bearer ${KEY}`);
        expect(r.clientId).toBeNull();
        expect(r.url).not.toContain(KEY);
      }
      const keys = client
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey);
      expect(JSON.stringify(keys)).not.toContain(KEY);
      expect(container.innerHTML).not.toContain(KEY);
      expect(
        JSON.stringify({ ...localStorage, ...sessionStorage }),
      ).not.toContain(KEY);
    });

    it("forgets the key and the jobs on Lock", async () => {
      mockAdmin(() => page(items));
      const { client } = renderWithProviders(<HistoryScreen />);
      await unlock();
      await screen.findAllByText("3 sketches");
      click("button", "Lock");
      expect(screen.getByLabelText("Admin key")).toHaveProperty("value", "");
      expect(screen.queryByText("3 sketches")).toBeNull();
      await waitFor(() =>
        expect(
          client.getQueryCache().findAll({ queryKey: ["jobs", "all"] }),
        ).toEqual([]),
      );
    });

    it.each([
      ["unauthorized", /didn't accept this key/],
      ["not_found", /isn't available on this server/],
    ] as const)("returns to the key form on %s", async (code, text) => {
      mockAdmin(() => problemResponse(code));
      renderWithProviders(<HistoryScreen />);
      await unlock();
      expect((await screen.findByRole("alert")).textContent).toMatch(text);
      expect(screen.getByLabelText("Admin key")).toHaveProperty("value", "");
    });

    it("works with a correct key after a wrong one", async () => {
      let ok = false;
      mockAdmin(() => (ok ? page(items) : problemResponse("unauthorized")));
      renderWithProviders(<HistoryScreen />);
      await unlock();
      await screen.findByRole("alert");
      ok = true;
      await unlock();
      expect(await screen.findByText("job_canceled000000000000")).toBeTruthy();
    });
  });
});
