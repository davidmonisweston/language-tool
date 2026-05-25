/**
 * Global Playwright auth setup.
 *
 * Signs in the E2E test user via the Supabase REST API (password grant),
 * then sets the @supabase/ssr session cookie directly in the browser context.
 * This avoids OTP email interception and the implicit-flow/PKCE mismatch.
 *
 * Required .env.local entries:
 *   NEXT_PUBLIC_SUPABASE_URL      — Supabase project URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY — anon key (for password sign-in REST call)
 *   SUPABASE_SERVICE_ROLE_KEY     — service role key (for user/profile management)
 *   E2E_TEST_EMAIL                — email for the permanent E2E test account
 *   E2E_TEST_PASSWORD             — password for that account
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
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const testEmail = process.env.E2E_TEST_EMAIL ?? "e2e@playwright.local";
const testPassword = process.env.E2E_TEST_PASSWORD ?? "E2ePlaywright123!";
const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";

setup("create authenticated session", async ({ page }) => {
  if (!supabaseUrl || !serviceKey || !anonKey) {
    throw new Error(
      "Missing env vars. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, " +
      "and SUPABASE_SERVICE_ROLE_KEY in .env.local."
    );
  }

  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Create test user with password (idempotent — finds existing user on conflict)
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
    // Ensure password is set (first run may have created without one)
    await admin.auth.admin.updateUserById(userId, { password: testPassword, email_confirm: true });
  } else {
    userId = created.user!.id;
  }

  // Ensure profile row and mandatory terms consent
  await Promise.all([
    admin.from("profiles").upsert({ id: userId, email: testEmail }, { onConflict: "id" }),
    admin.from("user_consents").upsert(
      [{ user_id: userId, consent_type: "terms", granted: true, version: 1 }],
      { onConflict: "user_id,consent_type" }
    ),
  ]);

  // Sign in via Supabase password grant — Node.js fetch, no browser involved
  const signInRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "apikey": anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });

  if (!signInRes.ok) {
    const body = await signInRes.text();
    throw new Error(`Supabase sign-in failed (${signInRes.status}): ${body}`);
  }

  const session = await signInRes.json() as {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
    expires_at: number;
    user: Record<string, unknown>;
  };

  if (!session.access_token) {
    throw new Error(`No access_token in sign-in response: ${JSON.stringify(session)}`);
  }

  // Build the session cookie that @supabase/ssr v0.4+ expects.
  // Format: "base64-<base64url(JSON)>" — chunked at 3180 chars if needed.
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
  const cookieValue = `base64-${b64}`;

  // Navigate to the site first so cookies land on the right domain
  await page.goto(baseUrl);

  const CHUNK_SIZE = 3180;
  if (cookieValue.length <= CHUNK_SIZE) {
    await page.context().addCookies([{
      name: `sb-${projectRef}-auth-token`,
      value: cookieValue,
      domain: "localhost",
      path: "/",
      sameSite: "Lax",
    }]);
  } else {
    const chunks = cookieValue.match(/.{1,3180}/g) ?? [];
    await page.context().addCookies(
      chunks.map((chunk, i) => ({
        name: `sb-${projectRef}-auth-token.${i}`,
        value: chunk,
        domain: "localhost",
        path: "/",
        sameSite: "Lax" as const,
      }))
    );
  }

  // Verify auth works — a guarded page must not redirect to sign-in
  await page.goto(`${baseUrl}/settings`);
  await expect(page).toHaveURL(/\/settings/, { timeout: 15_000 });

  await page.context().storageState({ path: AUTH_FILE });
});
