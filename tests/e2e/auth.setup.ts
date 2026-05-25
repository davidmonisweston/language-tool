/**
 * Global Playwright auth setup.
 *
 * Creates/ensures the E2E test user exists in Supabase, then signs in via the
 * test-only /api/e2e/auth route (password-based, no OTP) and saves the resulting
 * cookie session to .playwright/auth.json for reuse by all e2e tests.
 *
 * Required .env.local entries:
 *   E2E_TEST_SECRET   — random string, also set in the running Next.js process
 *   E2E_TEST_EMAIL    — email for the permanent E2E test account
 *   E2E_TEST_PASSWORD — password for that account
 *
 * Run with: npm run test:e2e
 * (Requires: npm run dev:local running on port 3001)
 */

import { test as setup, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

const AUTH_FILE = ".playwright/auth.json";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const testEmail = process.env.E2E_TEST_EMAIL ?? "e2e@playwright.local";
const testPassword = process.env.E2E_TEST_PASSWORD ?? "E2ePlaywright123!";
const e2eSecret = process.env.E2E_TEST_SECRET ?? "";
const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";

setup("create authenticated session", async ({ page }) => {
  if (!supabaseUrl || !serviceKey || !e2eSecret) {
    throw new Error(
      "Missing env vars for E2E auth setup. Set NEXT_PUBLIC_SUPABASE_URL, " +
      "SUPABASE_SERVICE_ROLE_KEY, and E2E_TEST_SECRET in .env.local."
    );
  }

  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Create test user, or find + reset password if they already exist
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: testEmail,
    password: testPassword,
    email_confirm: true,
  });

  let userId: string;
  if (createError) {
    const { data: { users } } = await admin.auth.admin.listUsers();
    const existing = users.find((u) => u.email === testEmail);
    if (!existing) throw new Error(`E2E user setup failed: ${createError.message}`);
    userId = existing.id;
    await admin.auth.admin.updateUserById(userId, { password: testPassword, email_confirm: true });
  } else {
    userId = created.user!.id;
  }

  // Ensure profile and mandatory terms consent exist
  await Promise.all([
    admin.from("profiles").upsert({ id: userId, email: testEmail }, { onConflict: "id" }),
    admin.from("user_consents").upsert(
      [{ user_id: userId, consent_type: "terms", granted: true, version: 1 }],
      { onConflict: "user_id,consent_type" }
    ),
  ]);

  // Sign in via the test-only route — sets the SSR session cookies
  const signinUrl = new URL(`${baseUrl}/api/e2e/auth`);
  signinUrl.searchParams.set("secret", e2eSecret);
  signinUrl.searchParams.set("email", testEmail);
  signinUrl.searchParams.set("password", testPassword);

  await page.goto(signinUrl.toString());
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });

  await page.context().storageState({ path: AUTH_FILE });
});
