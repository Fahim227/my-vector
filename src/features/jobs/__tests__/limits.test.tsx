import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BannerProvider,
  GlobalBanner,
  readLastUpload,
  useBanner,
} from "@/features/jobs";
import { UploadScreen } from "@/features/upload";
import { ApiProblem } from "@/lib/api/problem";
import { API, fixtures, problemResponse, RL_VECTOR } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { navigation } from "@/test/navigation";
import { renderWithProviders } from "@/test/renderWithProviders";

beforeEach(() => {
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
});
afterEach(() => vi.restoreAllMocks());

async function uploaded(container: HTMLElement, photo = false) {
  if (photo)
    await userEvent.click(
      await screen.findByRole("radio", { name: /Garment photo/ }),
    );
  await screen.findByText(/Drop (your flat sketch|a garment photo) here/);
  await userEvent.upload(
    container.querySelector<HTMLInputElement>('input[type="file"]')!,
    new File(["x"], "a.png", { type: "image/png" }),
  );
  await screen.findByText(/Looks like a/);
}

const convertBtn = () =>
  screen.getByRole("button", { name: "Convert to vector" });

describe("rate limit", () => {
  it("shows the countdown, blocks the primary button, then unblocks at zero", async () => {
    server.use(
      http.post(`${API}/v1/vector-jobs`, () =>
        problemResponse(
          "rate_limited",
          { "retry-after": "1" },
          { title: "Too many vector jobs" },
        ),
      ),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    const banner = await screen.findByRole("status");
    expect(banner.textContent).toContain("Too many vector jobs");
    expect(banner.textContent).toContain("You've reached the limit for now.");
    expect(banner.textContent).toMatch(/Try again in \d+ s/);
    expect(convertBtn()).toHaveProperty("disabled", true);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull(), {
      timeout: 3000,
    });
    expect(convertBtn()).toHaveProperty("disabled", false);
  });
});

describe("AI banners", () => {
  it("ai_budget_exhausted offers a switch to flat sketch that re-uploads as a flat sketch", async () => {
    server.use(
      http.post(`${API}/v1/sketch-jobs`, () =>
        problemResponse("ai_budget_exhausted", { "retry-after": "62631" }),
      ),
    );
    const kinds: string[] = [];
    server.use(
      http.post(`${API}/v1/uploads`, async ({ request }) => {
        const text = await request.text();
        const kind = /name="declared_kind"\r\n\r\n(\w+)/.exec(text)?.[1] ?? "?";
        kinds.push(kind);
        return HttpResponse.json(
          { ...fixtures.upload201, declared_kind: kind, detected_kind: kind },
          { status: 201 },
        );
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container, true);
    await userEvent.click(
      screen.getByRole("button", { name: "Generate flat sketches" }),
    );
    const banner = await screen.findByRole("status");
    expect(banner.textContent).toContain("Today's AI sketch budget is used up");
    expect(banner.textContent).toContain(
      "Try again after midnight UTC, or upload a flat sketch to convert it now.",
    );
    expect(banner.textContent).toMatch(/17 h 2[34] min/);
    await userEvent.click(
      screen.getByRole("button", { name: "Use a flat sketch instead" }),
    );
    expect(
      screen.getByRole("radio", { name: /I have a flat sketch/ }),
    ).toHaveProperty("checked", true);
    await waitFor(() => expect(kinds).toEqual(["photo", "flat_sketch"]));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("ai_disabled shows the same text without a countdown and refetches the config", async () => {
    let configGets = 0;
    let aiOn = true;
    server.use(
      http.get(`${API}/v1/config`, () => {
        configGets++;
        return HttpResponse.json({
          ...fixtures.config,
          sketch_jobs: { ...fixtures.config.sketch_jobs, enabled: aiOn },
        });
      }),
      http.post(`${API}/v1/sketch-jobs`, () => {
        aiOn = false;
        return problemResponse("ai_disabled");
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container, true);
    await userEvent.click(
      screen.getByRole("button", { name: "Generate flat sketches" }),
    );
    const banner = await screen.findByRole("status");
    expect(banner.textContent).toContain("Try again after midnight UTC");
    expect(banner.textContent).not.toMatch(/Try again in \d/);
    await waitFor(() => expect(configGets).toBe(2));
    expect(
      await screen.findByText("AI sketches are off right now."),
    ).toBeTruthy();
  });
});

describe("retryable failures", () => {
  it("service_unavailable shows Retry, which creates the job", async () => {
    let n = 0;
    server.use(
      http.post(`${API}/v1/vector-jobs`, () =>
        ++n === 1
          ? problemResponse("service_unavailable")
          : HttpResponse.json(fixtures.vectorQueued, {
              status: 202,
              headers: RL_VECTOR,
            }),
      ),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The service is busy");
    expect(alert.textContent).toContain("Try again in a minute.");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(
        `/vectors/${fixtures.vectorQueued.id}`,
      ),
    );
  });

  it("network Retry reuses the same Idempotency-Key", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post(`${API}/v1/vector-jobs`, ({ request }) => {
        keys.push(request.headers.get("idempotency-key"));
        return keys.length === 1
          ? HttpResponse.error()
          : HttpResponse.json(fixtures.vectorQueued, {
              status: 202,
              headers: RL_VECTOR,
            });
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Can't reach the server");
    expect(alert.textContent).toContain("Check your connection.");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it("uses a new key for a new click after a non-network failure", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post(`${API}/v1/vector-jobs`, ({ request }) => {
        keys.push(request.headers.get("idempotency-key"));
        return problemResponse("internal_error");
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Something went wrong on our side");
    expect(alert.textContent).toContain(
      `Request id ${fixtures.problems.internal_error.request_id}`,
    );
    await userEvent.click(convertBtn());
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("logs validation errors to the console and shows the generic banner", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.post(`${API}/v1/vector-jobs`, () =>
        problemResponse("validation_error"),
      ),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Something went wrong on our side",
    );
    expect(spy).toHaveBeenCalledWith(fixtures.problems.validation_error.errors);
  });

  it("silently retries once on idempotency_conflict with a new key", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post(`${API}/v1/vector-jobs`, ({ request }) => {
        keys.push(request.headers.get("idempotency-key"));
        return keys.length === 1
          ? problemResponse("idempotency_conflict")
          : HttpResponse.json(fixtures.vectorQueued, {
              status: 202,
              headers: RL_VECTOR,
            });
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the generic banner when the conflict repeats", async () => {
    let n = 0;
    server.use(
      http.post(
        `${API}/v1/vector-jobs`,
        () => (n++, problemResponse("idempotency_conflict")),
      ),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Something went wrong on our side",
    );
    expect(n).toBe(2);
  });

  it("ignores a second click while the first request is pending", async () => {
    let n = 0;
    server.use(
      http.post(`${API}/v1/vector-jobs`, async () => {
        n++;
        await new Promise((r) => setTimeout(r, 100));
        return HttpResponse.json(fixtures.vectorQueued, {
          status: 202,
          headers: RL_VECTOR,
        });
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.dblClick(convertBtn());
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(n).toBe(1);
  });

  it("shows a 404 on create as an expired upload with the empty drop zone", async () => {
    server.use(
      http.post(`${API}/v1/vector-jobs`, () =>
        problemResponse("not_found", {}, { detail: "Upload not found" }),
      ),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploaded(container);
    await userEvent.click(convertBtn());
    expect(
      await screen.findByText("Drop your flat sketch here, or choose a file"),
    ).toBeTruthy();
    expect(window.sessionStorage.getItem("f2v:lastUpload")).toBeNull();
  });
});

describe("banner lifecycle", () => {
  function Raise() {
    const b = useBanner();
    return (
      <button
        onClick={() =>
          b.show(new ApiProblem({ status: 500, code: "internal_error" }))
        }
      >
        raise
      </button>
    );
  }
  it("clears the banner on route change and can be dismissed", async () => {
    navigation.pathname = "/";
    const ui = () => (
      <BannerProvider>
        <GlobalBanner />
        <Raise />
      </BannerProvider>
    );
    const client = (
      await import("@/test/renderWithProviders")
    ).makeTestClient();
    const { QueryClientProvider } = await import("@tanstack/react-query");
    const wrap = (n: React.ReactNode) => (
      <QueryClientProvider client={client}>{n}</QueryClientProvider>
    );
    const { rerender } = render(wrap(ui()));
    await userEvent.click(screen.getByRole("button", { name: "raise" }));
    expect(screen.getByRole("alert")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "raise" }));
    expect(screen.getByRole("alert")).toBeTruthy();
    navigation.pathname = "/vectors/job_1";
    act(() => rerender(wrap(ui())));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("lastUpload", () => {
  const key = "f2v:lastUpload";
  it("returns a valid entry", () => {
    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        id: "upl_1",
        mode: "photo",
        expires_at: "2099-01-01T00:00:00Z",
      }),
    );
    expect(readLastUpload()).toEqual({
      id: "upl_1",
      mode: "photo",
      expires_at: "2099-01-01T00:00:00Z",
    });
  });
  it("drops and removes an expired entry", () => {
    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        id: "upl_1",
        mode: "photo",
        expires_at: "2000-01-01T00:00:00Z",
      }),
    );
    expect(readLastUpload()).toBeNull();
    expect(window.sessionStorage.getItem(key)).toBeNull();
  });
  it("drops an unparseable entry", () => {
    window.sessionStorage.setItem(key, "{nope");
    expect(readLastUpload()).toBeNull();
    expect(window.sessionStorage.getItem(key)).toBeNull();
  });
  it("returns null when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(readLastUpload()).toBeNull();
  });
});
