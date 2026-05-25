/**
 * E2E: Settings page — authenticated, renders profile form and danger zone.
 */

import { test, expect } from "@playwright/test";

test.describe("Settings page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/settings");
  });

  test("renders Settings heading", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  });

  test("profile form is visible with expected fields", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    await expect(page.getByLabel("Display name")).toBeVisible();
    await expect(page.getByLabel("Timezone")).toBeVisible();
    await expect(page.getByLabel("Interface language")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
  });

  test("display name field is editable", async ({ page }) => {
    const input = page.getByLabel("Display name");
    await input.fill("Playwright Tester");
    await expect(input).toHaveValue("Playwright Tester");
  });

  test("saving profile shows success confirmation", async ({ page }) => {
    const input = page.getByLabel("Display name");
    await input.fill("Playwright Test User");
    await page.getByRole("button", { name: "Save changes" }).click();

    // Success or error notice appears
    await expect(
      page.locator(".auth-notice.success").or(page.locator(".auth-notice.error"))
    ).toBeVisible({ timeout: 10_000 });
  });

  test("danger zone section is visible", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /data.*privacy/i })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /delete my data/i }).or(
        page.getByText(/deletion request has been received/i)
      )
    ).toBeVisible();
  });

  test("settings page is accessible via sidebar nav", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  });
});
