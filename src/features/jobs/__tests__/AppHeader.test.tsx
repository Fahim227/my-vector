import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppHeader } from "@/features/jobs";
import { renderWithProviders } from "@/test/renderWithProviders";

describe("AppHeader", () => {
  it("shows brand, dev badge and the two flow-B steps on /", () => {
    renderWithProviders(<AppHeader />);
    expect(screen.getByRole("link", { name: /Flat to Vector/ })).toBeTruthy();
    expect(screen.getByText("Prototype / dev")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Start over/ })).toBeNull();
  });

  it("uses the three flow-A steps on a sketches route and offers Start over", () => {
    renderWithProviders(<AppHeader />, { pathname: "/sketches/job_1" });
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("button", { name: /Start over/ })).toBeTruthy();
  });

  it("links to My Vectors on every page and never to the admin page", () => {
    for (const pathname of ["/", "/vectors/job_1", "/my-vectors"]) {
      const { container, unmount } = renderWithProviders(<AppHeader />, {
        pathname,
      });
      const link = screen.getByRole("link", { name: "My Vectors" });
      expect(link.getAttribute("href")).toBe("/my-vectors");
      expect(link.getAttribute("aria-current")).toBe(
        pathname === "/my-vectors" ? "page" : null,
      );
      expect(container.innerHTML).not.toContain("admin");
      unmount();
    }
  });

  it("shows no conversion steps outside the conversion flow", () => {
    renderWithProviders(<AppHeader />, { pathname: "/my-vectors" });
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /Start over/ })).toBeNull();
  });
});
