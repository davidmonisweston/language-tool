/**
 * E2E: Sign-out flow.
 *
 * Uses a fresh dedicated user so that signing out (which revokes the session
 * on the Supabase server) cannot invalidate the shared storageState token
 * that other test files rely on.
 */

import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";

async function signInFreshUser(page: import("@playwright/test").Page) {
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const suffix = Date.now();
  const email = `signout-e2e-${suffix}@playwright.local`;
  const password = "E2ePlaywright123!";

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`Failed to create sign-out test user: ${error.message}`);

  const userId = data.user!.id;
  await Promise.all([
    admin.from("profiles").upsert({ id: userId, email }, { onConflict: "id" }),
    admin.from("user_consents").upsert(
      [{ user_id: userId, consent_type: "terms", granted: true, version: 1 }],
      { onConflict: "user_id,consent_type" }
    ),
  ]);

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

test.describe("Sign-out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("sign-out clears session and redirects to /sign-in", async ({ page }) => {
    await signInFreshUser(page);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });

    await page.locator("aside.sidebar").getByRole("button", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/sign-in/, { timeout: 15_000 });

    // After sign-out the session is revoked; protected routes redirect back to sign-in
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/sign-in/, { timeout: 10_000 });
  });
});
