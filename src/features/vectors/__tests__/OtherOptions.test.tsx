import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { useFlow } from "@/features/jobs";
import { UploadScreen } from "@/features/upload";
import { VectorJobScreen } from "@/features/vectors";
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
const lastUpload = () =>
  window.sessionStorage.setItem(
    "f2v:lastUpload",
    JSON.stringify({
      id: fixtures.upload201.id,
      mode: "flat_sketch",
      expires_at: "2099-01-01T00:00:00Z",
    }),
  );

function Harness({ restore }: { restore: boolean }) {
  const flow = useFlow();
  const [show, setShow] = useState(false);
  if (show) return <UploadScreen />;
  return (
    <button
      onClick={() => {
        if (restore) flow.setUploadIntent({ restore: true, optionsOpen: true });
        setShow(true);
      }}
    >
      go
    </button>
  );
}

describe("result actions and restore (Convert with other options)", () => {
  it("shows five download links with the right hrefs for a result with all formats", async () => {
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => jobJson(fixtures.vectorSucceeded)),
    );
    renderWithProviders(<VectorJobScreen jobId={ID} />, {
      pathname: `/vectors/${ID}`,
    });
    await screen.findByRole("heading", { name: "Your vector is ready" });
    const expected: Record<string, string> = {
      "SVG for Illustrator": "svg",
      PDF: "pdf",
      EPS: "eps",
      "PNG preview": "png",
      "All (.zip)": "zip",
    };
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(5);
    for (const [name, fmt] of Object.entries(expected)) {
      const a = screen.getByRole("link", { name });
      expect(a.getAttribute("href")).toBe(
        `http://api.test/v1/jobs/${ID}/files/${fmt}`,
      );
      expect(a.hasAttribute("download")).toBe(true);
    }
    expect(screen.getByText("Garments found").textContent).toContain("2");
    expect(screen.getByText(/99\.4%/)).toBeTruthy();
    expect(screen.getAllByText("Stitching").length).toBeGreaterThan(0);
  });

  it("leaves the Stitching layer out of the list when the API omits it", async () => {
    const layers = fixtures.vectorSucceeded.result.layers.filter(
      (l) => l.name !== "Stitching",
    );
    server.use(
      http.get(`${API}/v1/jobs/:id`, () =>
        jobJson({
          ...fixtures.vectorSucceeded,
          result: { ...fixtures.vectorSucceeded.result, layers },
        }),
      ),
    );
    renderWithProviders(<VectorJobScreen jobId={ID} />, {
      pathname: `/vectors/${ID}`,
    });
    await screen.findByRole("heading", { name: "Your vector is ready" });
    expect(screen.queryByText("Stitching")).toBeNull();
    expect(screen.getByText("Seams")).toBeTruthy();
  });

  it("Convert with other options sets the restore intent and goes home", async () => {
    server.use(
      http.get(`${API}/v1/jobs/:id`, () => jobJson(fixtures.vectorSucceeded)),
    );
    renderWithProviders(<VectorJobScreen jobId={ID} />, {
      pathname: `/vectors/${ID}`,
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Convert with other options" }),
    );
    expect(navigation.push).toHaveBeenCalledWith("/");
    expect(
      screen.queryByRole("button", { name: "Try another style" }),
    ).toBeNull();
  });

  it("restores the last upload with the options panel open", async () => {
    lastUpload();
    const { container } = renderWithProviders(<Harness restore />);
    await userEvent.click(screen.getByRole("button", { name: "go" }));
    expect(await screen.findByText("pant.jpeg")).toBeTruthy();
    expect(container.querySelector("details")?.open).toBe(true);
    expect(screen.getByAltText("Your uploaded image").getAttribute("src")).toBe(
      fixtures.upload201.preview_url,
    );
    let body: unknown;
    server.use(
      http.post(`${API}/v1/vector-jobs`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(fixtures.vectorQueued, {
          status: 202,
          headers: RL_VECTOR,
        });
      }),
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: /Keep exact line weights/ }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Convert to vector" }),
      ).toHaveProperty("disabled", false),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Convert to vector" }),
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(`/vectors/${ID}`),
    );
    expect(body).toEqual({
      source: { type: "upload", upload_id: fixtures.upload201.id },
      options: { keep_line_weights: true },
    });
  });

  it("does not restore on a plain visit", async () => {
    lastUpload();
    renderWithProviders(<Harness restore={false} />);
    await userEvent.click(screen.getByRole("button", { name: "go" }));
    expect(
      await screen.findByText("Drop your flat sketch here, or choose a file"),
    ).toBeTruthy();
  });

  it("falls back to the empty drop zone and clears the entry when the upload expired", async () => {
    lastUpload();
    server.use(
      http.get(`${API}/v1/uploads/:id`, () => problemResponse("not_found")),
    );
    renderWithProviders(<Harness restore />);
    await userEvent.click(screen.getByRole("button", { name: "go" }));
    expect(
      await screen.findByText("Drop your flat sketch here, or choose a file"),
    ).toBeTruthy();
    await waitFor(() =>
      expect(window.sessionStorage.getItem("f2v:lastUpload")).toBeNull(),
    );
  });
});
