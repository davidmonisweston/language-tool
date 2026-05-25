/**
 * E2E: Dashboard page — authenticated, renders content, no crashes.
 */

import { test, expect } from "@playwright/test";

test.describe("Dashboard", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard");
  });

  test("renders greeting heading", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /goedendag/i })).toBeVisible();
  });

  test("shows stat cards for lessons done and due reviews", async ({ page }) => {
    await expect(page.getByText("Lessons done")).toBeVisible();
    await expect(page.getByText("Due reviews")).toBeVisible();
  });

  test("shows current band pill", async ({ page }) => {
    // The band pill is always rendered (e.g. 'Intro', 'A1', etc.)
    const bandPill = page.locator(".pill").first();
    await expect(bandPill).toBeVisible();
  });

  test("Start lesson button is present", async ({ page }) => {
    // StartLessonButton renders a link or button to begin a lesson
    await expect(
      page.getByRole("link", { name: /start lesson/i }).or(
        page.getByRole("button", { name: /start lesson/i })
      )
    ).toBeVisible();
  });

  test("can-do progress section is visible", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /can-do progress/i })).toBeVisible();
  });

  test("skill balance section is visible", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /skill balance/i })).toBeVisible();
  });

  test("navigation links to placement/learn", async ({ page }) => {
    await page.getByRole("link", { name: "Learn" }).first().click();
    await expect(page).toHaveURL(/\/placement/);
  });
});
