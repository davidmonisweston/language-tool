/**
 * E2E: Sidebar navigation and sign-out.
 */

import { test, expect } from "@playwright/test";

test.describe("Navigation", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard");
  });

  test("sidebar renders all primary nav links", async ({ page }) => {
    const sidebar = page.locator("aside.sidebar");
    await expect(sidebar.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Learn" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Review" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Progress" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Settings" })).toBeVisible();
  });

  test("sign-out button is visible in sidebar", async ({ page }) => {
    await expect(page.locator("aside.sidebar").getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  test("Home link is active on /dashboard", async ({ page }) => {
    const homeLink = page.locator("aside.sidebar").getByRole("link", { name: "Home" });
    await expect(homeLink).toHaveClass(/active/);
  });

  test("sidebar nav links navigate to correct routes", async ({ page }) => {
    const routes: [string, RegExp][] = [
      ["Learn", /\/placement/],
      ["Review", /\/reviews/],
      ["Progress", /\/progress/],
      ["Settings", /\/settings/],
    ];

    const sidebar = page.locator("aside.sidebar");
    for (const [label, urlPattern] of routes) {
      await page.goto("/dashboard");
      await sidebar.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(urlPattern, { timeout: 10_000 });
    }
  });

  test("sign-out clears session and redirects to /sign-in", async ({ page }) => {
    await page.locator("aside.sidebar").getByRole("button", { name: "Sign out" }).click();

    // After sign-out, should redirect to /sign-in
    await expect(page).toHaveURL(/\/sign-in/, { timeout: 15_000 });

    // Navigating to a protected route should redirect back to /sign-in
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/sign-in/, { timeout: 10_000 });
  });

  test("mobile tab bar is rendered on dashboard", async ({ page }) => {
    // Tab bar is always in the DOM (CSS hides/shows it at breakpoints)
    await expect(page.locator("nav.tab-bar")).toBeAttached();
  });
});
