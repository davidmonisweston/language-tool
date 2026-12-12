/**
 * E2E: Sign-in page behaviour (unauthenticated).
 *
 * These tests clear the stored session so they see the page as a logged-out visitor.
 */

import { test, expect } from "@playwright/test";

// All tests in this file run without a saved auth session
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Sign-in page", () => {
  test("a failed callback explains how to request a fresh link", async ({ page }) => {
    await page.goto("/callback");
    // Scoped to the card: Next.js also renders a (hidden) route-announcer alert.
    await expect(page.locator(".auth-card").getByRole("alert")).toContainText("open it in this browser");
    await expect(page.getByLabel("Email address")).toBeEditable();
  });

  test("renders email form with expected elements", async ({ page }) => {
    await page.goto("/sign-in");

    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send sign-in link" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create one" })).toBeVisible();
  });

  test("submit with empty email is blocked by HTML validation — no network call", async ({ page }) => {
    await page.goto("/sign-in");

    // Track whether the server action was invoked
    let serverCalled = false;
    page.on("request", (req) => {
      if (req.method() === "POST") serverCalled = true;
    });

    await page.getByRole("button", { name: "Send sign-in link" }).click();

    // HTML `required` blocks submission — success state should not appear
    await expect(page.getByText(/check your email/i)).not.toBeVisible();
    expect(serverCalled, "server action should not be called for empty email").toBe(false);
  });

  test("valid email submission shows link-sent confirmation", async ({ page }) => {
    await page.goto("/sign-in");

    await page.getByLabel("Email address").fill(`playwright-test-${Date.now()}@playwright.test`);
    await page.getByRole("button", { name: "Send sign-in link" }).click();

    // Wait for either the success notice or an OTP error (Supabase rate limit / SMTP not configured)
    await page.waitForTimeout(3_000);
    const hasOtpError = await page.getByText(/could not send|too many link requests/i).isVisible().catch(() => false);
    if (hasOtpError) {
      test.skip(true, "Supabase OTP unavailable — rate limit or SMTP not configured");
      return;
    }

    // Shows success notice — input form hides
    await expect(page.getByText(/check your email/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel("Email address")).not.toBeVisible();
  });

  test("sign-up link navigates to /sign-up", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("link", { name: "Create one" }).click();
    await expect(page).toHaveURL(/\/sign-up/);
  });

  test("protected route redirects to sign-in when unauthenticated", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/sign-in/, { timeout: 10_000 });
  });
});
