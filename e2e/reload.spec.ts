import { expect, test } from "@playwright/test";
import { READY, startFlowB } from "./helpers";

test("reloading mid-job continues the same job", async ({ page }) => {
  await startFlowB(page);
  const url = page.url();
  await page.reload();
  expect(page.url()).toBe(url);
  await expect(
    page.getByRole("heading", {
      name: /Converting to vector|Your vector is ready/,
    }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: READY })).toBeVisible({
    timeout: 120_000,
  });
});
