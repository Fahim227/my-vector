import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { ConfigSummary } from "@/features/config";
import { API, fixtures } from "@/test/msw/handlers";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/renderWithProviders";

describe("ConfigSummary", () => {
  it("lists the config formats and whether AI is on", async () => {
    renderWithProviders(<ConfigSummary />);
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(await screen.findByText("svg, pdf, eps, png, zip")).toBeTruthy();
    expect(screen.getByText("on")).toBeTruthy();
  });

  it("shows AI off when the config says so", async () => {
    server.use(
      http.get(`${API}/v1/config`, () =>
        HttpResponse.json({
          ...fixtures.config,
          sketch_jobs: { ...fixtures.config.sketch_jobs, enabled: false },
        }),
      ),
    );
    renderWithProviders(<ConfigSummary />);
    expect(await screen.findByText("off")).toBeTruthy();
  });
});
