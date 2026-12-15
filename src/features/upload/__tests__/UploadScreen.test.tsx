import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { UploadScreen } from "@/features/upload";
import {
  API,
  fixtures,
  problemResponse,
  readUploadForm,
  RL_UPLOAD,
} from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/renderWithProviders";

const png = (name = "pant.png", size = 2048, type = "image/png") => {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

let posts: { kind: string; filename: string }[] = [];
beforeEach(() => {
  posts = [];
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
});

function trackUploads(respond?: (kind: string) => Response) {
  server.use(
    http.post(`${API}/v1/uploads`, async ({ request }) => {
      const form = await readUploadForm(request);
      const kind = String(form.declared_kind);
      posts.push({ kind, filename: String(form.filename) });
      return (
        respond?.(kind) ??
        HttpResponse.json(
          { ...fixtures.upload201, declared_kind: kind, detected_kind: kind },
          { status: 201, headers: RL_UPLOAD },
        )
      );
    }),
  );
}

const fileInput = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[type="file"]')!;

describe("UploadScreen", () => {
  it("shows loading, then the flat-sketch empty state", async () => {
    renderWithProviders(<UploadScreen />);
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(
      await screen.findByText("Drop your flat sketch here, or choose a file"),
    ).toBeTruthy();
    expect(
      screen.getByRole("radio", { name: /I have a flat sketch/ }),
    ).toHaveProperty("checked", true);
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();
  });

  it("disables the photo card when AI sketches are off", async () => {
    server.use(
      http.get(`${API}/v1/config`, () =>
        HttpResponse.json({
          ...fixtures.config,
          sketch_jobs: { ...fixtures.config.sketch_jobs, enabled: false },
        }),
      ),
    );
    renderWithProviders(<UploadScreen />);
    expect(
      await screen.findByText("AI sketches are off right now."),
    ).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Garment photo/ })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("uploads a flat sketch with its declared kind and shows the matching hint", async () => {
    trackUploads();
    const { container } = renderWithProviders(<UploadScreen />);
    await screen.findByText("Drop your flat sketch here, or choose a file");
    await userEvent.upload(fileInput(container), png());
    expect(await screen.findByText(/Looks like a flat sketch ✓/)).toBeTruthy();
    expect(posts).toHaveLength(1);
    expect(posts[0]?.kind).toBe("flat_sketch");
    expect(screen.getByText("pant.png")).toBeTruthy();
    expect(window.sessionStorage.getItem("f2v:lastUpload")).toContain(
      fixtures.upload201.id,
    );
  });

  it("uploads in photo mode", async () => {
    trackUploads();
    const { container } = renderWithProviders(<UploadScreen />);
    await userEvent.click(
      await screen.findByRole("radio", { name: /Garment photo/ }),
    );
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    await userEvent.upload(fileInput(container), png("jacket.png"));
    expect(
      await screen.findByText(/Looks like a garment photo ✓/),
    ).toBeTruthy();
    expect(posts[0]?.kind).toBe("photo");
  });

  it("never sends a 25 MB file or a GIF", async () => {
    trackUploads();
    const { container } = renderWithProviders(<UploadScreen />);
    await screen.findByText("Drop your flat sketch here, or choose a file");
    await userEvent.upload(
      fileInput(container),
      png("big.png", 25 * 1000 * 1000),
      { applyAccept: false },
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "This file is over 20 MB.",
    );
    await userEvent.upload(
      fileInput(container),
      png("a.gif", 100, "image/gif"),
      { applyAccept: false },
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Only JPG and PNG images work.",
    );
    expect(posts).toHaveLength(0);
  });

  it("shows the switch hint for a mismatch and switching re-uploads exactly once", async () => {
    trackUploads((kind) =>
      HttpResponse.json(
        kind === "flat_sketch"
          ? fixtures.uploadMismatch
          : {
              ...fixtures.upload201,
              declared_kind: "photo",
              detected_kind: "photo",
            },
        { status: 201, headers: RL_UPLOAD },
      ),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await screen.findByText("Drop your flat sketch here, or choose a file");
    await userEvent.upload(fileInput(container), png());
    expect(await screen.findByText(/This looks like a photo\./)).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Switch to Garment photo" }),
    );
    expect(
      await screen.findByText(/Looks like a garment photo ✓/),
    ).toBeTruthy();
    expect(posts).toHaveLength(2);
    expect(posts[1]?.kind).toBe("photo");
    // same file re-uploaded
    expect(posts[1]?.filename).toBe("pant.png");
  });

  it("ignores a stale response when the mode changes mid-upload", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    let n = 0;
    server.use(
      http.post(`${API}/v1/uploads`, async ({ request }) => {
        const kind = String((await readUploadForm(request)).declared_kind);
        if (++n === 1) await gate;
        return HttpResponse.json(
          {
            ...fixtures.upload201,
            id: `upl_${kind}`,
            declared_kind: kind,
            detected_kind: kind,
          },
          { status: 201, headers: RL_UPLOAD },
        );
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await screen.findByText("Drop your flat sketch here, or choose a file");
    await userEvent.upload(fileInput(container), png());
    await userEvent.click(screen.getByRole("radio", { name: /Garment photo/ }));
    await waitFor(() =>
      expect(window.sessionStorage.getItem("f2v:lastUpload")).toContain(
        "upl_photo",
      ),
    );
    await act(async () => {
      release();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(window.sessionStorage.getItem("f2v:lastUpload")).toContain(
      "upl_photo",
    );
  });

  it.each([
    [
      "invalid_image",
      "Each side must be between 256 and 8000 px; this image is 180 × 140 px.",
    ],
    ["file_too_large", "This file is over 20 MB."],
    ["unsupported_media_type", "Only JPG and PNG images work."],
  ] as const)(
    "shows the inline message for a server %s",
    async (code, message) => {
      server.use(
        http.post(`${API}/v1/uploads`, () => problemResponse(code, RL_UPLOAD)),
      );
      const { container } = renderWithProviders(<UploadScreen />);
      await screen.findByText("Drop your flat sketch here, or choose a file");
      await userEvent.upload(fileInput(container), png());
      expect((await screen.findByRole("alert")).textContent).toContain(message);
      // file card cleared
      expect(
        screen.getByText("Drop your flat sketch here, or choose a file"),
      ).toBeTruthy();
    },
  );

  it("shows a banner with the countdown for a rate-limited upload", async () => {
    server.use(
      http.post(`${API}/v1/uploads`, () =>
        problemResponse(
          "rate_limited",
          { "retry-after": "1080" },
          { title: "Too many uploads" },
        ),
      ),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await screen.findByText("Drop your flat sketch here, or choose a file");
    await userEvent.upload(fileInput(container), png());
    const banner = await screen.findByRole("status");
    expect(banner.textContent).toContain("Too many uploads");
    expect(banner.textContent).toContain("Try again in 18 min");
  });
});
