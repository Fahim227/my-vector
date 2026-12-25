import { fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminJobsScreen } from "@/features/admin";
import { API, problemResponse } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/renderWithProviders";
import {
  advance,
  chip,
  click,
  items,
  mockJobs,
  page,
  running,
  sketch,
  type Reply,
} from "@/test/jobListHelpers";

afterEach(() => vi.useRealTimers());

describe("AdminJobsScreen", () => {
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
    renderWithProviders(<AdminJobsScreen />);
    expect(await screen.findByText("job_canceled000000000000")).toBeTruthy();
    expect(screen.queryByLabelText("Admin key")).toBeNull();
    expect(screen.queryByRole("button", { name: "Lock" })).toBeNull();
    expect(seen).toHaveLength(2);
    expect(seen.every((r) => !r.headers.has("authorization"))).toBe(true);
    expect(direct).toHaveLength(0);
  });

  it("asks for a key when the one from .env is rejected", async () => {
    mockServerKey(() => problemResponse("unauthorized"));
    renderWithProviders(<AdminJobsScreen />);
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /ADMIN_API_KEY from .env/,
    );
    expect(screen.getByLabelText("Admin key")).toBeTruthy();
  });

  async function unlock() {
    fireEvent.change(await screen.findByLabelText("Admin key"), {
      target: { value: ` ${KEY} ` },
    });
    click("button", "Show all jobs");
  }

  it("asks for the key, sends it as a bearer token and shows raw errors", async () => {
    const seen = mockAdmin((q) =>
      page(q.getAll("status").includes("queued") ? [running] : items),
    );
    const { client, container } = renderWithProviders(<AdminJobsScreen />);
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
    const { client } = renderWithProviders(<AdminJobsScreen />);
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
    renderWithProviders(<AdminJobsScreen />);
    await unlock();
    expect((await screen.findByRole("alert")).textContent).toMatch(text);
    expect(screen.getByLabelText("Admin key")).toHaveProperty("value", "");
  });

  it("works with a correct key after a wrong one", async () => {
    let ok = false;
    mockAdmin(() => (ok ? page(items) : problemResponse("unauthorized")));
    renderWithProviders(<AdminJobsScreen />);
    await unlock();
    await screen.findByRole("alert");
    ok = true;
    await unlock();
    expect(await screen.findByText("job_canceled000000000000")).toBeTruthy();
  });

  it("filters: type applies to both lists, status to the history only", async () => {
    const calls = mockJobs({}, "/jobs");
    renderWithProviders(<AdminJobsScreen />);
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

  it("does not take a type change for a finished job", async () => {
    vi.useFakeTimers();
    const calls = mockJobs(
      {
        active: (q) => page(q.get("type") === "sketch" ? [] : [running]),
      },
      "/jobs",
    );
    renderWithProviders(<AdminJobsScreen />);
    await advance(500);
    chip("Type", "Sketches");
    await advance(500);
    expect(calls.active).toHaveLength(2);
    // One per type filter, no extra refetch.
    expect(calls.history).toHaveLength(2);
  });

  it("links sketch jobs and never asks for this browser's own list", async () => {
    const own = mockJobs({});
    mockJobs({ history: () => page(items) }, "/jobs");
    renderWithProviders(<AdminJobsScreen />);
    await screen.findByText("3 sketches");
    expect(
      screen.getAllByRole("link", { name: "AI sketches" })[0],
    ).toHaveProperty("href", `${API}/sketches/${sketch.id}`);
    expect(own.active.length + own.history.length).toBe(0);
  });
});
