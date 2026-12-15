import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { GARMENT_PHOTO, READY, chooseFile, startFlowB } from "./helpers";

async function noViolations(page: Page, name: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const summary = results.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
  );
  expect(summary, name).toEqual([]);
}

for (const width of [375, 1280]) {
  test.describe(`axe at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("upload screens", async ({ page }) => {
      await page.goto("/");
      await expect(
        page.getByText("Drop your flat sketch here, or choose a file"),
      ).toBeVisible();
      await noViolations(page, "upload, flat sketch, empty");
      await page
        .getByRole("radio", { name: /Garment photo/ })
        .check({ force: true });
      await noViolations(page, "upload, photo, empty");
      await chooseFile(page, GARMENT_PHOTO);
      await expect(page.getByText(/looks like a/i)).toBeVisible();
      await noViolations(page, "upload, photo, uploaded");
    });

    test("converting, result and expired", async ({ page }) => {
      await startFlowB(page);
      await noViolations(page, "converting");
      await expect(page.getByRole("heading", { name: READY })).toBeVisible({
        timeout: 120_000,
      });
      await noViolations(page, "result");
      await page.goto("/vectors/job_expiredExample00000000");
      await expect(
        page.getByRole("heading", { name: /expired/ }),
      ).toBeVisible();
      await noViolations(page, "expired");
    });

    test("drawing and choose a sketch", async ({ page }) => {
      await page.goto("/");
      await page
        .getByRole("radio", { name: /Garment photo/ })
        .check({ force: true });
      await chooseFile(page, GARMENT_PHOTO);
      await page
        .getByRole("button", { name: "Generate flat sketches" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Drawing your flat sketches" }),
      ).toBeVisible();
      await noViolations(page, "drawing sketches");
      await expect(
        page.getByRole("heading", { name: "Choose a flat sketch" }),
      ).toBeVisible({
        timeout: 120_000,
      });
      await noViolations(page, "choose a sketch");
    });
  });
}
