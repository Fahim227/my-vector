import { expect, test } from "@playwright/test";
import { GARMENT_PHOTO, READY, chooseFile } from "./helpers";

test("garment photo -> 3 sketches -> one converts to a vector", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("radio", { name: /Garment photo/ })
    .check({ force: true });
  await chooseFile(page, GARMENT_PHOTO);
  await expect(page.getByText(/looks like a/i)).toBeVisible();
  await page.getByRole("button", { name: "Generate flat sketches" }).click();
  await expect(page).toHaveURL(/\/sketches\/job_/);
  await expect(
    page.getByRole("heading", { name: "Choose a flat sketch" }),
  ).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByRole("radio")).toHaveCount(3);
  await page
    .getByRole("radio", { name: /Technical detail/ })
    .check({ force: true });
  await page.getByRole("button", { name: "Convert to vector" }).click();
  await expect(page).toHaveURL(/\/vectors\/job_/);
  await expect(page.getByRole("heading", { name: READY })).toBeVisible({
    timeout: 120_000,
  });
});
