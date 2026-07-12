import { expect, test } from "@playwright/test";

test("loads the offline vertical slice with both couriers and a scoreboard", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Parcel Panic");
  await expect(page.locator("#score-blue")).toHaveText("0");
  await expect(page.locator("#score-red")).toHaveText("0");
  await expect(page.locator("canvas")).toBeVisible();
});
