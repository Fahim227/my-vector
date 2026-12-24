import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { VectorJobScreen } from "@/features/vectors";
import { FakeEventSource } from "@/test/fakeEventSource";
import {
  API,
  fixtures,
  jobJson,
  problemResponse,
  RL_VECTOR,
} from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { navigation } from "@/test/navigation";
import { renderWithProviders } from "@/test/renderWithProviders";

const ID = fixtures.vectorQueued.id;
const jobRoute = (body: unknown) =>
  server.use(http.get(`${API}/v1/jobs/:id`, () => jobJson(body)));
const render = () =>
  renderWithProviders(<VectorJobScreen jobId={ID} />, {
    pathname: `/vectors/${ID}`,
  });

describe("VectorJobScreen", () => {
  it("rebuilds the result from GET after a reload", async () => {
    jobRoute(fixtures.vectorSucceeded);
    render();
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(
      await screen.findByRole("heading", { name: "Your vector is ready" }),
    ).toBeTruthy();
    const svg = screen.getByRole("link", { name: /SVG for Illustrator/ });
    expect(svg.getAttribute("href")).toBe(
      `http://api.test/v1/jobs/${ID}/files/svg`,
    );
    expect(
      screen.getByAltText("Vector preview, front and back").getAttribute("src"),
    ).toBe(`http://api.test/v1/jobs/${ID}/files/svg`);
  });

  it("shows queued, then progress, then the result by polling", async () => {
    let n = 0;
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => {
        n++;
        return jobJson(
          n === 1
            ? fixtures.vectorQueued
            : n === 2
              ? fixtures.vectorRunning
              : fixtures.vectorSucceeded,
        );
      }),
    );
    render();
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    FakeEventSource.instances[0]!.fail(2);
    expect(
      (await screen.findAllByText("Waiting for a free worker…")).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/checking every 2 s/)).toBeTruthy();
    await waitFor(
      () =>
        expect(
          screen
            .getByRole("progressbar", { name: "Conversion progress" })
            .getAttribute("aria-valuenow"),
        ).toBe("60"),
      { timeout: 4000 },
    );
    expect(
      await screen.findByRole(
        "heading",
        { name: "Your vector is ready" },
        { timeout: 4000 },
      ),
    ).toBeTruthy();
  }, 10000);

  it("shows the Expired view on 404", async () => {
    render();
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => problemResponse("not_found")),
    );
    expect(
      await screen.findByRole("heading", {
        name: "This result has expired or doesn't exist",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start over" })).toBeTruthy();
  });

  it("redirects a sketch job to the sketches route", async () => {
    jobRoute(fixtures.sketchSucceeded);
    render();
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith(`/sketches/${ID}`),
    );
  });

  it.each([
    [
      "vectorize_failed",
      "We couldn't trace this image. Clear black lines on a white background work best.",
      ["Try another image", "Try again"],
    ],
    [
      "vectorize_timeout",
      "This image took too long to trace. Try a smaller or simpler image.",
      ["Try another image"],
    ],
    [
      "export_failed",
      "We traced it but couldn't create the files.",
      ["Try again with SVG only"],
    ],
    [
      "unsupported_format",
      "We traced it but couldn't create the files.",
      ["Try again with SVG only"],
    ],
    [
      "source_not_found",
      "Your image expired before we could start.",
      ["Start over"],
    ],
    [
      "storage_unavailable",
      "We couldn't reach file storage. This is usually temporary.",
      ["Try again"],
    ],
    [
      "vectorizer_unavailable",
      "The converter isn't available on the server right now. This isn't a problem with your image.",
      ["Try again"],
    ],
    ["worker_lost", "Something went wrong while processing.", ["Try again"]],
    ["worker_timeout", "Something went wrong while processing.", ["Try again"]],
    ["internal_error", "Something went wrong while processing.", ["Try again"]],
    ["brand_new_code", "Something went wrong while processing.", ["Try again"]],
  ])(
    "shows copy and actions for error code %s",
    async (code, message, actions) => {
      jobRoute({
        ...fixtures.vectorFailed,
        error: { code, detail: "boom detail", stage: "curves" },
      });
      render();
      expect(
        await screen.findByRole("heading", { name: "Conversion failed" }),
      ).toBeTruthy();
      expect(screen.getByText(message)).toBeTruthy();
      for (const a of actions)
        expect(screen.getByRole("button", { name: a })).toBeTruthy();
      expect(screen.getAllByRole("button")).toHaveLength(actions.length);
      const details = screen.getByText(/error\.detail: boom detail/);
      expect(details.textContent).toContain(`job ${ID}`);
      expect(details.textContent).toContain("error.stage: curves");
    },
  );

  it("retries a failed job with SVG only using the last upload", async () => {
    window.sessionStorage.setItem(
      "f2v:lastUpload",
      JSON.stringify({
        id: fixtures.upload201.id,
        mode: "flat_sketch",
        expires_at: "2099-01-01T00:00:00Z",
      }),
    );
    jobRoute({
      ...fixtures.vectorFailed,
      error: { code: "export_failed", detail: null, stage: "exporting" },
    });
    let body: unknown;
    server.use(
      http.post(`${API}/v1/vector-jobs`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { ...fixtures.vectorQueued, id: "job_new" },
          { status: 202, headers: RL_VECTOR },
        );
      }),
    );
    render();
    await userEvent.click(
      await screen.findByRole("button", { name: "Try again with SVG only" }),
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith("/vectors/job_new"),
    );
    expect(body).toEqual({
      source: { type: "upload", upload_id: fixtures.upload201.id },
      options: { formats: ["svg"] },
    });
  });

  it("shows the Canceled view", async () => {
    jobRoute(fixtures.jobCanceled);
    render();
    expect(
      await screen.findByRole("heading", { name: "Conversion canceled" }),
    ).toBeTruthy();
    expect(screen.getByText("Nothing was kept from this run.")).toBeTruthy();
  });

  it("hides accuracy when line_f1 is null, and only links the formats that exist", async () => {
    const result = {
      ...fixtures.vectorSucceeded.result,
      files: {
        svg: `/v1/jobs/${ID}/files/svg`,
        zip: `/v1/jobs/${ID}/files/zip`,
      },
      accuracy: { line_f1: null },
    };
    jobRoute({ ...fixtures.vectorSucceeded, result });
    render();
    await screen.findByRole("heading", { name: "Your vector is ready" });
    expect(screen.queryByText(/Line accuracy/)).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "All (.zip)" })).toBeTruthy();
    // no png: the SVG is still the preview
    expect(
      screen.getByAltText("Vector preview, front and back").getAttribute("src"),
    ).toContain("/files/svg");
  });

  it("has no primary download button when the SVG is missing", async () => {
    jobRoute({
      ...fixtures.vectorSucceeded,
      result: {
        ...fixtures.vectorSucceeded.result,
        files: {
          pdf: `/v1/jobs/${ID}/files/pdf`,
          png: `/v1/jobs/${ID}/files/png`,
        },
      },
    });
    render();
    await screen.findByRole("heading", { name: "Your vector is ready" });
    expect(
      screen.queryByRole("link", { name: /SVG for Illustrator/ }),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "PDF" })).toBeTruthy();
    // no svg: the PNG is the preview
    expect(
      screen.getByAltText("Vector preview, front and back").getAttribute("src"),
    ).toBe(`http://api.test/v1/jobs/${ID}/files/png`);
  });

  describe("live progress and cancel", () => {
    it("shows live stage progress from SSE events", async () => {
      jobRoute(fixtures.vectorRunning);
      render();
      await screen.findByRole("heading", { name: "Converting to vector" });
      await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
      act(() =>
        FakeEventSource.instances[0]!.emit("progress", {
          seq: 4,
          type: "progress",
          status: "running",
          stage: "writing",
          progress: 85,
          message: null,
          job_url: `/v1/jobs/${ID}`,
        }),
      );
      expect(
        screen
          .getByRole("progressbar", { name: "Conversion progress" })
          .getAttribute("aria-valuenow"),
      ).toBe("85");
      expect(
        screen.getAllByText("Writing the layered SVG").length,
      ).toBeGreaterThan(1);
      expect(screen.queryByText(/checking every 2 s/)).toBeNull();
    });

    it("cancel leads to the Canceled view", async () => {
      jobRoute(fixtures.vectorRunning);
      render();
      server.use(
        http.post(`${API}/v1/jobs/:id/cancel`, () =>
          HttpResponse.json(fixtures.jobCanceled, { status: 202 }),
        ),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      expect(
        await screen.findByRole("heading", { name: "Conversion canceled" }),
      ).toBeTruthy();
    });

    it("a 409 on cancel refetches and shows the real end state", async () => {
      let gets = 0;
      server.use(
        http.get(`${API}/v1/jobs/:id`, () => {
          gets++;
          return jobJson(
            gets === 1 ? fixtures.vectorRunning : fixtures.vectorSucceeded,
          );
        }),
        http.post(`${API}/v1/jobs/:id/cancel`, () =>
          problemResponse("invalid_state"),
        ),
      );
      render();
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      expect(
        await screen.findByRole("heading", { name: "Your vector is ready" }),
      ).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("ignores double clicks while a cancel is pending", async () => {
      jobRoute(fixtures.vectorRunning);
      let posts = 0;
      server.use(
        http.post(`${API}/v1/jobs/:id/cancel`, async () => {
          posts++;
          await new Promise((r) => setTimeout(r, 100));
          return HttpResponse.json(fixtures.jobCanceled, { status: 202 });
        }),
      );
      render();
      const btn = await screen.findByRole("button", { name: "Cancel" });
      await userEvent.dblClick(btn);
      await screen.findByRole("heading", { name: "Conversion canceled" });
      expect(posts).toBe(1);
    });

    it("keeps the Canceled view when a late terminal event arrives", async () => {
      jobRoute(fixtures.vectorRunning);
      render();
      server.use(
        http.post(`${API}/v1/jobs/:id/cancel`, () =>
          HttpResponse.json(fixtures.jobCanceled, { status: 202 }),
        ),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      await screen.findByRole("heading", { name: "Conversion canceled" });
      server.use(
        http.get(`${API}/v1/jobs/:id`, () => jobJson(fixtures.jobCanceled)),
      );
      act(() =>
        FakeEventSource.instances[0]!.emit("canceled", {
          seq: 9,
          type: "canceled",
          status: "canceled",
          stage: "ink",
          progress: 5,
          message: null,
          job_url: `/v1/jobs/${ID}`,
        }),
      );
      expect(
        screen.getByRole("heading", { name: "Conversion canceled" }),
      ).toBeTruthy();
    });
  });
});
