import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MyVectorsScreen } from "@/features/history";
import { API, problemResponse } from "@/test/msw/handlers";
import { renderWithProviders } from "@/test/renderWithProviders";
import {
  advance,
  chip,
  click,
  limited,
  mockJobs,
  page,
  running,
  section,
  vector,
  vectors,
} from "@/test/jobListHelpers";

const failed = vectors[1]!;

afterEach(() => vi.useRealTimers());

describe("MyVectorsScreen", () => {
  it("shows links, downloads and failure copy", async () => {
    mockJobs({ active: () => page([running]), history: () => page(vectors) });
    renderWithProviders(<MyVectorsScreen />);
    const history = section("History");
    expect(
      (await history.findAllByRole("link", { name: "Vector conversion" }))[0],
    ).toHaveProperty("href", `${API}/vectors/${vector.id}`);
    for (const f of ["svg", "pdf", "eps", "png", "zip"]) {
      expect(
        history.getByRole("link", { name: `Download ${f.toUpperCase()}` }),
      ).toHaveProperty("href", `${API}/v1/jobs/${vector.id}/files/${f}`);
    }
    expect(history.getByText(/We couldn't trace this image/)).toBeTruthy();
    expect(screen.queryByText(/internal trace detail/)).toBeNull();
    expect(await section("Running").findByText("Finding the ink")).toBeTruthy();
    expect(screen.getByRole("progressbar")).toHaveProperty(
      "ariaValueNow",
      "30",
    );
  });

  it("shows loading, then the empty states", async () => {
    renderWithProviders(<MyVectorsScreen />);
    expect(screen.getAllByText("Loading…")).toHaveLength(2);
    expect(await screen.findByText("Nothing is running.")).toBeTruthy();
    expect(await screen.findByText("No vectors yet.")).toBeTruthy();
  });

  it("loads more with the cursor and the same filters", async () => {
    const calls = mockJobs({
      history: (q) => (q.has("cursor") ? page([failed]) : page([vector], "c1")),
    });
    renderWithProviders(<MyVectorsScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText(/We couldn't trace/)).toBeTruthy();
    expect(
      screen.getAllByRole("link", { name: "Vector conversion" }),
    ).toHaveLength(2);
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
    renderWithProviders(<MyVectorsScreen />);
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
    renderWithProviders(<MyVectorsScreen />);
    expect(
      await screen.findByText("Can't load your vectors right now."),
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
    renderWithProviders(<MyVectorsScreen />);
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
    renderWithProviders(<MyVectorsScreen />);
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

  it("waits for Retry-After when a poll is rate limited", async () => {
    vi.useFakeTimers();
    let n = 0;
    const calls = mockJobs({
      active: () => (++n === 2 ? limited("20") : page([running])),
    });
    renderWithProviders(<MyVectorsScreen />);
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
    const calls = mockJobs({ history: () => page(vectors) });
    const { client, container } = renderWithProviders(<MyVectorsScreen />);
    await screen.findByText(/We couldn't trace/);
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

  it("asks only for this browser's vectors and has no admin controls", async () => {
    const calls = mockJobs({});
    renderWithProviders(<MyVectorsScreen />);
    await screen.findByText("No vectors yet.");
    chip("Status", "Failed");
    expect(
      await screen.findByText("No vectors match this filter."),
    ).toBeTruthy();
    expect(calls.history.at(-1)!.getAll("status")).toEqual(["failed"]);
    expect(calls.active).toHaveLength(1);
    for (const q of [...calls.active, ...calls.history])
      expect(q.get("type")).toBe("vector");
    expect(screen.queryByRole("radiogroup", { name: "Type" })).toBeNull();
    expect(screen.queryByText(/All jobs/)).toBeNull();
  });
});
