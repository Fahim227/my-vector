import { expect, test } from "@playwright/test";
import { READY, startFlowB } from "./helpers";

test("flat sketch converts to a vector and the SVG link redirects", async ({
  page,
  request,
}) => {
  await startFlowB(page);
  await expect(page.getByRole("heading", { name: READY })).toBeVisible({
    timeout: 120_000,
  });
  const href = await page
    .getByRole("link", { name: /SVG for Illustrator/ })
    .getAttribute("href");
  expect(href).toContain("/files/svg");
  const res = await request.get(href!, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
});
