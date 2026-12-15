import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { UploadScreen } from "@/features/upload";
import { API, fixtures, RL_SKETCH } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { navigation } from "@/test/navigation";
import { renderWithProviders } from "@/test/renderWithProviders";

beforeEach(() => {
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
});

describe("UploadScreen flow A", () => {
  it("offers garment and style chips from the config with all styles selected", async () => {
    renderWithProviders(<UploadScreen />);
    await userEvent.click(
      await screen.findByRole("radio", { name: /Garment photo/ }),
    );
    expect(
      screen
        .getByRole("radio", { name: "Auto-detect" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    for (const s of [
      "Technical detail",
      "Clean outline",
      "Bold presentation",
    ]) {
      expect(
        screen.getByRole("button", { name: s }).getAttribute("aria-pressed"),
      ).toBe("true");
    }
    expect(
      screen.getByRole("button", { name: "Generate flat sketches" }),
    ).toHaveProperty("disabled", true);
  });

  it("never lets the last style be deselected", async () => {
    renderWithProviders(<UploadScreen />);
    await userEvent.click(
      await screen.findByRole("radio", { name: /Garment photo/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Clean outline" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Bold presentation" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Technical detail" }),
    );
    expect(
      screen
        .getByRole("button", { name: "Technical detail" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("uploads a photo then starts a sketch job with the chosen options in config order", async () => {
    let body: unknown;
    let key: string | null = null;
    server.use(
      http.post(`${API}/v1/sketch-jobs`, async ({ request }) => {
        body = await request.json();
        key = request.headers.get("idempotency-key");
        return HttpResponse.json(fixtures.sketchQueued, {
          status: 202,
          headers: RL_SKETCH,
        });
      }),
    );
    const { container } = renderWithProviders(<UploadScreen />);
    await userEvent.click(
      await screen.findByRole("radio", { name: /Garment photo/ }),
    );
    await userEvent.click(screen.getByRole("radio", { name: "Polo" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Technical detail" }),
    ); // off
    await userEvent.click(
      screen.getByRole("button", { name: "Technical detail" }),
    ); // on again
    await userEvent.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(["x"], "polo.png", { type: "image/png" }),
    );
    await screen.findByText(/Looks like a garment photo ✓/);
    await userEvent.click(
      screen.getByRole("button", { name: "Generate flat sketches" }),
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(
        `/sketches/${fixtures.sketchQueued.id}`,
      ),
    );
    expect(body).toEqual({
      upload_id: fixtures.upload201.id,
      garment_type: "polo",
      styles: ["technical", "clean", "bold"],
    });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
  });
});
