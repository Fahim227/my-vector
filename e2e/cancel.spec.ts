import { expect, test } from "@playwright/test";
import { startFlowB } from "./helpers";

test("cancel while converting shows the Canceled view", async ({ page }) => {
  await startFlowB(page);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("heading", { name: "Conversion canceled" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start over" }).first(),
  ).toBeVisible();
});
