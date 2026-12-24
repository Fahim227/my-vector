import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SketchJobScreen } from "@/features/sketches";
import { FakeEventSource } from "@/test/fakeEventSource";
import {
  API,
  fixtures,
  jobJson,
  problemResponse,
  RL_SKETCH,
  RL_VECTOR,
} from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { navigation } from "@/test/navigation";
import { renderWithProviders } from "@/test/renderWithProviders";

const ID = fixtures.sketchQueued.id;
const jobRoute = (body: unknown) =>
  server.use(http.get(`${API}/v1/jobs/:id`, () => jobJson(body)));
const render = () =>
  renderWithProviders(<SketchJobScreen jobId={ID} />, {
    pathname: `/sketches/${ID}`,
  });
const progress = (p: number, seq: number) => ({
  seq,
  type: "progress" as const,
  status: "running" as const,
  stage: "generating",
  progress: p,
  message: null,
  job_url: `/v1/jobs/${ID}`,
});
const lastUpload = () =>
  window.sessionStorage.setItem(
    "f2v:lastUpload",
    JSON.stringify({
      id: fixtures.upload201.id,
      mode: "photo",
      expires_at: "2099-01-01T00:00:00Z",
    }),
  );

afterEach(() => vi.restoreAllMocks());

describe("SketchJobScreen: drawing", () => {
  it("shows the queued state", async () => {
    jobRoute(fixtures.sketchQueued);
    render();
    expect(
      (await screen.findAllByText("Waiting for a free worker…")).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("heading", { name: "Drawing your flat sketches" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it.each([
    [36, "1 of 3 styles ready"],
    [62, "2 of 3 styles ready"],
    [88, "3 of 3 styles ready"],
  ])("shows %i%% as '%s'", async (pct, text) => {
    jobRoute(fixtures.sketchRunning);
    render();
    await screen.findByRole("heading", { name: "Drawing your flat sketches" });
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    act(() => FakeEventSource.instances[0]!.emit("progress", progress(pct, 3)));
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getAllByText("Drawing flat sketches").length).toBeGreaterThan(
      0,
    );
  });

  it("shows the polling note once the stream falls back", async () => {
    jobRoute(fixtures.sketchRunning);
    render();
    await screen.findByRole("heading", { name: "Drawing your flat sketches" });
    expect(screen.queryByText(/checking every 2 s/)).toBeNull();
    act(() => FakeEventSource.instances[0]!.fail(2));
    expect(await screen.findByText(/checking every 2 s/)).toBeTruthy();
  });

  it("switches to the chooser without navigation on completion", async () => {
    let ended = false;
    server.use(
      http.get(`${API}/v1/jobs/:id`, () =>
        jobJson(ended ? fixtures.sketchSucceeded : fixtures.sketchRunning),
      ),
    );
    render();
    await screen.findByRole("heading", { name: "Drawing your flat sketches" });
    ended = true;
    act(() =>
      FakeEventSource.instances[0]!.emit("completed", {
        ...progress(100, 9),
        type: "completed",
        status: "succeeded",
        stage: "done",
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Choose a flat sketch" }),
    ).toBeTruthy();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("asks for confirmation before canceling a running sketch job", async () => {
    jobRoute(fixtures.sketchRunning);
    let posts = 0;
    server.use(
      http.post(`${API}/v1/jobs/:id/cancel`, () => {
        posts++;
        return HttpResponse.json(
          { ...fixtures.jobCanceled, type: "sketch" },
          { status: 202 },
        );
      }),
    );
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    render();
    const btn = await screen.findByRole("button", { name: "Cancel" });
    await userEvent.click(btn);
    expect(confirm).toHaveBeenCalledWith(
      "Cancel these sketches? The AI budget for this request is still used.",
    );
    expect(posts).toBe(0);
    await userEvent.click(btn);
    expect(
      await screen.findByRole("heading", { name: "Sketches canceled" }),
    ).toBeTruthy();
    expect(posts).toBe(1);
  });

  it("does not ask for confirmation for a queued sketch job", async () => {
    jobRoute(fixtures.sketchQueued);
    server.use(
      http.post(`${API}/v1/jobs/:id/cancel`, () =>
        HttpResponse.json(
          { ...fixtures.jobCanceled, type: "sketch" },
          { status: 202 },
        ),
      ),
    );
    const confirm = vi.spyOn(window, "confirm");
    render();
    await userEvent.click(
      await screen.findByRole("button", { name: "Cancel" }),
    );
    await screen.findByRole("heading", { name: "Sketches canceled" });
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("SketchJobScreen: choose", () => {
  it("shows one radio card per option and gates Convert on a selection", async () => {
    jobRoute(fixtures.sketchSucceeded);
    render();
    expect(
      await screen.findByRole("heading", { name: "Choose a flat sketch" }),
    ).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    for (const t of [
      "Technical detail",
      "Clean outline",
      "Bold presentation",
    ]) {
      expect(screen.getByAltText(`${t} flat sketch option`)).toBeTruthy();
    }
    expect(screen.getByText("Select a sketch to continue")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Convert to vector" }),
    ).toHaveProperty("disabled", true);
    await userEvent.click(screen.getByRole("radio", { name: /Clean outline/ }));
    expect(screen.getByText("Clean outline selected")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Convert to vector" }),
    ).toHaveProperty("disabled", false);
  });

  it("shows a note for a failed style and no card for it", async () => {
    jobRoute(fixtures.sketchPartial);
    render();
    await screen.findByRole("heading", { name: "Choose a flat sketch" });
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(
      screen.getByText(
        "We couldn't draw the Bold presentation style this time.",
      ),
    ).toBeTruthy();
  });

  it("converts the chosen option and navigates to the vector job", async () => {
    jobRoute(fixtures.sketchSucceeded);
    let body: unknown;
    server.use(
      http.post(`${API}/v1/vector-jobs`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { ...fixtures.vectorQueued, id: "job_vec_from_sketch" },
          { status: 202, headers: RL_VECTOR },
        );
      }),
    );
    render();
    await userEvent.click(
      await screen.findByRole("radio", { name: /Technical detail/ }),
    );
    await userEvent.click(screen.getByText("Vector options"));
    await userEvent.click(
      screen.getByRole("checkbox", { name: /Detect dashed stitching/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Convert to vector" }),
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(
        "/vectors/job_vec_from_sketch",
      ),
    );
    expect(body).toEqual({
      source: {
        type: "sketch_option",
        sketch_option_id: "opt_technical00000000001",
      },
      options: { detect_stitching: false },
    });
  });

  it("refreshes a sketch image exactly once on <img> error", async () => {
    jobRoute(fixtures.sketchSucceeded);
    let gets = 0;
    server.use(
      http.get(`${API}/v1/sketch-options/:id`, () => {
        gets++;
        return HttpResponse.json(fixtures.sketchOption);
      }),
    );
    render();
    const img = await screen.findByAltText(
      "Technical detail flat sketch option",
    );
    fireEvent.error(img);
    await waitFor(() =>
      expect(img.getAttribute("src")).toBe(fixtures.sketchOption.image_url),
    );
    fireEvent.error(img);
    await new Promise((r) => setTimeout(r, 50));
    expect(gets).toBe(1);
    expect(img.getAttribute("src")).toBe(fixtures.sketchOption.image_url);
  });

  it("regenerates with the same upload and shows the remaining count", async () => {
    jobRoute(fixtures.sketchSucceeded);
    lastUpload();
    let body: unknown;
    server.use(
      http.post(`${API}/v1/sketch-jobs`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { ...fixtures.sketchQueued, id: "job_sketch_new" },
          { status: 202, headers: RL_SKETCH },
        );
      }),
    );
    render();
    await userEvent.click(
      await screen.findByRole("button", { name: /Regenerate/ }),
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith("/sketches/job_sketch_new"),
    );
    expect(body).toEqual({
      upload_id: fixtures.upload201.id,
      garment_type: "auto",
      styles: ["technical", "clean", "bold"],
    });
    expect(
      screen.getByRole("button", { name: /Regenerate/ }).textContent,
    ).toContain("4 left today");
  });

  it("goes home when Regenerate has no upload to reuse", async () => {
    jobRoute(fixtures.sketchSucceeded);
    render();
    await userEvent.click(
      await screen.findByRole("button", { name: /Regenerate/ }),
    );
    expect(navigation.push).toHaveBeenCalledWith("/");
  });

  it("refetches the job when the tab regains focus after 10 minutes", async () => {
    let gets = 0;
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => {
        gets++;
        return jobJson(fixtures.sketchSucceeded);
      }),
    );
    render();
    await screen.findByRole("heading", { name: "Choose a flat sketch" });
    const before = gets;
    document.dispatchEvent(new Event("visibilitychange")); // fresh data: no refetch
    await new Promise((r) => setTimeout(r, 30));
    expect(gets).toBe(before);
    const realNow = Date.now;
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + 11 * 60_000);
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(gets).toBe(before + 1));
  });
});

describe("SketchJobScreen: end states", () => {
  it.each([
    [
      "ai_refused",
      "The AI couldn't draw this photo. Try a clearer photo of a single garment.",
      ["Try another photo"],
    ],
    ["ai_unavailable", "The AI service is busy right now.", ["Try again"]],
    ["ai_timeout", "The AI service is busy right now.", ["Try again"]],
    [
      "ai_request_rejected",
      "We couldn't create sketches for this photo.",
      ["Try again", "Start over"],
    ],
    [
      "sketch_failed",
      "We couldn't create sketches for this photo.",
      ["Try again", "Start over"],
    ],
    ["worker_lost", "Something went wrong while processing.", ["Try again"]],
  ])("shows copy and actions for %s", async (code, message, actions) => {
    jobRoute({
      ...fixtures.sketchFailed,
      error: { code, detail: "d", stage: "generating" },
    });
    render();
    expect(
      await screen.findByRole("heading", { name: "We couldn't draw sketches" }),
    ).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    for (const a of actions)
      expect(screen.getByRole("button", { name: a })).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(actions.length);
  });

  it("shows the Canceled view", async () => {
    jobRoute({ ...fixtures.jobCanceled, type: "sketch" });
    render();
    expect(
      await screen.findByRole("heading", { name: "Sketches canceled" }),
    ).toBeTruthy();
  });

  it("shows the Expired view on 404", async () => {
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => problemResponse("not_found")),
    );
    render();
    expect(
      await screen.findByRole("heading", {
        name: "This result has expired or doesn't exist",
      }),
    ).toBeTruthy();
  });

  it("redirects a vector job to the vectors route", async () => {
    jobRoute(fixtures.vectorSucceeded);
    render();
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith(`/vectors/${ID}`),
    );
  });
});
