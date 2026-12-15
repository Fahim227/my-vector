import { expect, test } from "@playwright/test";

test("an unknown or expired job id shows the Expired view", async ({
  page,
}) => {
  await page.goto("/vectors/job_expiredExample00000000");
  await expect(
    page.getByRole("heading", {
      name: "This result has expired or doesn't exist",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page).toHaveURL("/");
});
