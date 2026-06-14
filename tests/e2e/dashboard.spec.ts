/**
 * E2E: Dashboard page — authenticated, renders content, no crashes.
 */

import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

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
    // StartLessonButton renders "Start next lesson"
    await expect(
      page.getByRole("link", { name: /start next lesson/i }).or(
        page.getByRole("button", { name: /start next lesson/i })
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

// ---------------------------------------------------------------------------
// Due-reviews banner — guards two regressions that unit tests can't see:
//   1. white-on-near-white text (the .continue-banner.warn contrast bug), and
//   2. a raw chunk id leaking into the label instead of a human phrase.
//
// In Supabase mode (USE_SUPABASE_STORE=true, what dev:local uses here) per-user
// reviewSchedules live in profiles.preferences (JSON, no FK — which is exactly
// how a scenario-chunk id ends up there). We seed one overdue chunk review for
// the E2E user via the service client, and complete any open lesson_attempts so
// no active session suppresses the banner, then restore both afterwards. The
// chunk id is a real content chunk so its phrase resolves from the bundle.
// ---------------------------------------------------------------------------
test.describe("Dashboard — due-reviews banner", () => {
  const CHUNK_ID = "nl.scenario.huisarts.chunk.ik_ben_verkouden";
  const CHUNK_TEXT = "Ik ben verkouden.";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const testEmail = process.env.E2E_TEST_EMAIL ?? "e2e@playwright.local";
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let userId: string;
  let prefsBackup: Record<string, unknown>;
  let reopenedSessions: { id: string; status: string }[] = [];

  // Relative luminance + WCAG contrast ratio for two "rgb(r, g, b)" strings.
  function parseRgb(s: string): [number, number, number] {
    const m = s.match(/\d+(?:\.\d+)?/g) ?? [];
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  }
  function luminance([r, g, b]: [number, number, number]): number {
    const a = [r, g, b].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  function contrastRatio(c1: string, c2: string): number {
    const [l1, l2] = [luminance(parseRgb(c1)), luminance(parseRgb(c2))];
    const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
    return (hi + 0.05) / (lo + 0.05);
  }

  test.beforeEach(async () => {
    const { data: { users } } = await admin.auth.admin.listUsers();
    const user = users.find((u) => u.email === testEmail);
    if (!user) throw new Error(`E2E user ${testEmail} not found`);
    userId = user.id;

    // Seed exactly one overdue chunk review, backing up existing preferences.
    const { data: profile } = await admin.from("profiles").select("preferences").eq("id", userId).single();
    prefsBackup = (profile?.preferences as Record<string, unknown>) ?? {};
    await admin.from("profiles").update({
      preferences: {
        ...prefsBackup,
        reviewSchedules: [{
          id: "e2e-due-banner-review", itemId: CHUNK_ID, userId,
          status: "exposed", intervalDays: 1, dueAt: new Date(Date.now() - 60_000).toISOString(),
          lastResult: "success", timesSeen: 1, consecutiveSuccesses: 1, lapsesCount: 0,
        }],
      },
    }).eq("id", userId);

    // No active session must hide the banner — complete any open attempts.
    const { data: open } = await admin.from("lesson_attempts")
      .select("id,status").eq("user_id", userId).neq("status", "completed");
    reopenedSessions = (open ?? []) as { id: string; status: string }[];
    for (const s of reopenedSessions) {
      await admin.from("lesson_attempts").update({ status: "completed" }).eq("id", s.id);
    }
  });

  test.afterEach(async () => {
    if (!userId) return;
    await admin.from("profiles").update({ preferences: prefsBackup }).eq("id", userId);
    for (const s of reopenedSessions) {
      await admin.from("lesson_attempts").update({ status: s.status }).eq("id", s.id);
    }
    reopenedSessions = [];
  });

  test("renders the human phrase, never the raw chunk id", async ({ page }) => {
    await page.goto("/dashboard");
    const banner = page.locator(".continue-banner.warn");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(CHUNK_TEXT);
    await expect(banner).not.toContainText("nl.scenario");
    await expect(banner).not.toContainText(".chunk.");
  });

  test("banner text has readable contrast against its background", async ({ page }) => {
    await page.goto("/dashboard");
    const banner = page.locator(".continue-banner.warn");
    await expect(banner).toBeVisible();
    const { color, background } = await banner.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { color: cs.color, background: cs.backgroundColor };
    });
    // WCAG AA for normal text is 4.5:1. The old white-on-#FFFAF0 bug was ~1.05:1.
    expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(4.5);
  });
});
