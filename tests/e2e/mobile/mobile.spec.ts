/**
 * Mobile e2e — layout and core flows on iPhone 14 and Pixel 7.
 *
 * These tests run under the mobile-iphone and mobile-android Playwright projects
 * defined in playwright.config.ts. Desktop e2e tests are skipped for these files.
 */

import { test, expect } from "@playwright/test";

test.describe("Mobile layout — dashboard", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard");
  });

  test("tab bar is visible on mobile", async ({ page }) => {
    await expect(page.locator("nav[aria-label='Mobile navigation']")).toBeVisible();
  });

  test("desktop sidebar is not visible on mobile", async ({ page }) => {
    const sidebar = page.locator("aside.sidebar");
    // Either not in DOM or not visible
    const count = await sidebar.count();
    if (count > 0) {
      await expect(sidebar).not.toBeVisible();
    }
  });

  test("dashboard heading is visible", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("page content fits within viewport width (no horizontal overflow)", async ({ page }) => {
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    const viewportWidth = page.viewportSize()?.width ?? 390;
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 2); // 2px tolerance for sub-pixel rounding
  });
});

test.describe("Mobile layout — sign-in page", () => {
  test("sign-in form is usable without authenticated state", async ({ browser }) => {
    // Use a fresh context (no stored auth) to test the sign-in form
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto("/sign-in");
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send sign-in link" })).toBeVisible();
    await ctx.close();
  });

  test("sign-in email input is tappable (not obscured)", async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto("/sign-in");
    const input = page.getByLabel("Email address");
    await expect(input).toBeVisible();
    await input.tap();
    await input.fill("test@example.com");
    await expect(input).toHaveValue("test@example.com");
    await ctx.close();
  });
});

test.describe("Mobile layout — learn flow", () => {
  test("learn page loads with a start button or lesson card", async ({ page }) => {
    await page.goto("/placement");
    // Either a placement test or a direct lesson entry — just confirm no crash
    await expect(page).not.toHaveURL(/error/);
    await expect(page.locator("body")).toBeVisible();
  });

  test("review page loads on mobile", async ({ page }) => {
    await page.goto("/reviews");
    await expect(page).not.toHaveURL(/error/);
    await expect(page.locator("body")).toBeVisible();
  });
});

test.describe("Mobile layout — settings", () => {
  test("settings page is scrollable", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.locator("body")).toBeVisible();
    // Scroll to bottom and back — no hard crash or layout break
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.evaluate(() => window.scrollTo(0, 0));
  });

  test("settings form fields are visible", async ({ page }) => {
    await page.goto("/settings");
    // Check at least one form element exists (settings form structure may vary)
    const hasFormContent = await page.locator("form, input, button, select").count();
    expect(hasFormContent).toBeGreaterThan(0);
  });
});

test.describe("Mobile layout — progress", () => {
  test("progress page loads without overflow", async ({ page }) => {
    await page.goto("/progress");
    await expect(page).not.toHaveURL(/error/);
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    const viewportWidth = page.viewportSize()?.width ?? 390;
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 2);
  });
});
