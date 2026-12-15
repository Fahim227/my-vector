import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { UploadScreen } from "@/features/upload";
import { API, fixtures, RL_VECTOR } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { navigation } from "@/test/navigation";
import { renderWithProviders } from "@/test/renderWithProviders";

beforeEach(() => {
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
});

async function uploadSketch(container: HTMLElement) {
  await screen.findByText("Drop your flat sketch here, or choose a file");
  const input =
    container.querySelector<HTMLInputElement>('input[type="file"]')!;
  await userEvent.upload(
    input,
    new File(["x"], "pant.png", { type: "image/png" }),
  );
  await screen.findByText(/Looks like a flat sketch ✓/);
}

describe("UploadScreen flow B", () => {
  it("lists the config formats and keeps Convert disabled until the upload succeeds", async () => {
    renderWithProviders(<UploadScreen />);
    const convert = await screen.findByRole("button", {
      name: "Convert to vector",
    });
    expect(convert).toHaveProperty("disabled", true);
    await userEvent.click(screen.getByText("Options"));
    for (const f of ["SVG", "PDF", "EPS", "PNG", "ZIP"]) {
      expect(screen.getByRole("button", { name: f })).toBeTruthy();
    }
  });

  it("converts with default options by sending no options, then navigates", async () => {
    let body: unknown;
    let idemKey: string | null = null;
    server.use(
      http.post(`${API}/v1/vector-jobs`, async ({ request }) => {
        body = await request.json();
        idemKey = request.headers.get("idempotency-key");
        return HttpResponse.json(fixtures.vectorQueued, {
          status: 202,
          headers: RL_VECTOR,
        });
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploadSketch(container);
    await userEvent.click(
      screen.getByRole("button", { name: "Convert to vector" }),
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(
        `/vectors/${fixtures.vectorQueued.id}`,
      ),
    );
    expect(body).toEqual({
      source: { type: "upload", upload_id: fixtures.upload201.id },
    });
    expect(idemKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("sends only the changed option and never outer_line_fill", async () => {
    let raw = "";
    server.use(
      http.post(`${API}/v1/vector-jobs`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(fixtures.vectorQueued, {
          status: 202,
          headers: RL_VECTOR,
        });
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await uploadSketch(container);
    await userEvent.click(screen.getByText("Options"));
    await userEvent.click(
      screen.getByRole("checkbox", { name: /Detect dashed stitching/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Convert to vector" }),
    );
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(JSON.parse(raw)).toEqual({
      source: { type: "upload", upload_id: fixtures.upload201.id },
      options: { detect_stitching: false },
    });
    expect(raw).not.toContain("outer_line_fill");
  });

  it("keeps at least one format selected", async () => {
    renderWithProviders(<UploadScreen />);
    await screen.findByRole("button", { name: "Convert to vector" });
    await userEvent.click(screen.getByText("Options"));
    for (const f of ["PDF", "EPS", "PNG", "ZIP"])
      await userEvent.click(screen.getByRole("button", { name: f }));
    await userEvent.click(screen.getByRole("button", { name: "SVG" }));
    expect(
      screen.getByRole("button", { name: "SVG" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
