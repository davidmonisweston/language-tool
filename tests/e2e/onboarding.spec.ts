/**
 * E2E: Onboarding consent flow.
 *
 * Uses a fresh user with NO consent to verify the onboarding gate works,
 * then verifies that submitting all required consents unlocks the app.
 *
 * The E2E test user (from auth.setup) already has terms consent, so it
 * bypasses onboarding. These tests use a separate transient user.
 */

import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const e2eSecret = process.env.E2E_TEST_SECRET ?? "";
const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";

// Helper: create a fresh user with no consent and sign them in
async function signInFreshUser(page: import("@playwright/test").Page) {
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const suffix = Date.now();
  const email = `onboarding-e2e-${suffix}@playwright.local`;
  const password = "E2ePlaywright123!";

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`Failed to create fresh onboarding user: ${error.message}`);

  const userId = data.user!.id;
  await admin.from("profiles").upsert({ id: userId, email }, { onConflict: "id" });

  const signinUrl = new URL(`${baseUrl}/api/e2e/auth`);
  signinUrl.searchParams.set("secret", e2eSecret);
  signinUrl.searchParams.set("email", email);
  signinUrl.searchParams.set("password", password);

  await page.goto(signinUrl.toString());

  return { userId, admin };
}

test.describe("Onboarding consent gate", () => {
  test("new user without consent is redirected to /onboarding", async ({ page }) => {
    await signInFreshUser(page);

    // The auth route redirects to /dashboard; callback gate should then redirect to /onboarding
    // Or the user manually navigates to a protected route
    await page.goto("/dashboard");
    // Server component redirects to /onboarding when terms consent is missing
    await expect(page).toHaveURL(/\/onboarding/, { timeout: 10_000 });
  });

  test("onboarding page renders required consent checkboxes", async ({ page }) => {
    await signInFreshUser(page);
    await page.goto("/onboarding");

    await expect(page.getByRole("checkbox", { name: /terms of use/i })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /privacy policy/i })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /ai processing/i })).toBeVisible();
  });

  test("submitting without required consents shows validation", async ({ page }) => {
    await signInFreshUser(page);
    await page.goto("/onboarding");

    // Try to submit without checking required boxes
    await page.getByRole("button", { name: /continue/i }).click();

    // HTML required attribute blocks submission — still on onboarding
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("submitting all required consents redirects to dashboard", async ({ page }) => {
    await signInFreshUser(page);
    await page.goto("/onboarding");

    // Check all required boxes
    await page.getByRole("checkbox", { name: /terms of use/i }).check();
    await page.getByRole("checkbox", { name: /privacy policy/i }).check();
    await page.getByRole("checkbox", { name: /ai processing/i }).check();

    await page.getByRole("button", { name: /continue/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  });
});
