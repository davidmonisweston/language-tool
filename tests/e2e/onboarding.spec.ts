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
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";

// Creates a fresh user with no consent and sets their session cookie in the browser context.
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
  // intentionally no user_consents row — this user is unconsented

  const signInRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "apikey": anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!signInRes.ok) throw new Error(`Sign-in failed: ${await signInRes.text()}`);

  const session = await signInRes.json() as {
    access_token: string; refresh_token: string; token_type: string;
    expires_in: number; expires_at: number; user: Record<string, unknown>;
  };

  const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
  const sessionJson = JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    token_type: session.token_type ?? "bearer",
    expires_in: session.expires_in ?? 3600,
    expires_at: session.expires_at,
    user: session.user,
  });
  const b64 = Buffer.from(sessionJson, "utf8")
    .toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  await page.goto(baseUrl);
  await page.context().addCookies([{
    name: `sb-${projectRef}-auth-token`,
    value: `base64-${b64}`,
    domain: "localhost",
    path: "/",
    sameSite: "Lax",
  }]);

  return { userId, admin };
}

test.describe("Onboarding consent gate", () => {
  test("onboarding page renders required consent checkboxes", async ({ page }) => {
    await signInFreshUser(page);
    await page.goto("/onboarding");

    await expect(page.getByRole("checkbox", { name: /terms of use/i })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /privacy policy/i })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /ai processing/i })).toBeVisible();
  });

  test("submitting without required consents stays on onboarding", async ({ page }) => {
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

    await page.getByRole("checkbox", { name: /terms of use/i }).check();
    await page.getByRole("checkbox", { name: /privacy policy/i }).check();
    await page.getByRole("checkbox", { name: /ai processing/i }).check();

    await page.getByRole("button", { name: /continue/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  });
});
