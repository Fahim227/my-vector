import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const PANT = path.join(__dirname, "fixtures", "pant.jpeg");
export const GARMENT_PHOTO = path.join(
  __dirname,
  "fixtures",
  "garment-photo.jpg",
);

export async function chooseFile(page: Page, file: string) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

/** Flow B up to the Converting screen. */
export async function startFlowB(page: Page) {
  await page.goto("/");
  await chooseFile(page, PANT);
  await expect(page.getByText(/Looks like a flat sketch/)).toBeVisible();
  await page.getByRole("button", { name: "Convert to vector" }).click();
  await expect(page).toHaveURL(/\/vectors\/job_/);
}

export const READY = "Your vector is ready";
