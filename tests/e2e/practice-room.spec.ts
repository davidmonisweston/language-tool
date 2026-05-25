/**
 * E2E: Practice Room — scenario listing and session start.
 *
 * Skips gracefully when FEATURE_SCENARIO_MODE is off (page returns 404).
 * When the feature is on, verifies that clicking "Start" on a scenario
 * creates a real lesson session and lands on the lesson player — not a
 * "Lesson session not found" error from a raw lesson ID being used as a
 * session ID.
 */

import { test, expect } from "@playwright/test";

/** UUID v4 pattern — session IDs are UUIDs, lesson IDs are slugs. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test.describe("Practice Room", () => {
  test("practice room page loads or returns 404 when feature is off", async ({ page }) => {
    const response = await page.goto("/practice-room");
    expect([200, 404]).toContain(response?.status());
  });

  test("scenario Start button navigates to a session URL (UUID), not a lesson-ID URL", async ({ page }) => {
    const response = await page.goto("/practice-room");

    if (response?.status() === 404) {
      test.skip();
      return;
    }

    // At least one Start button must be present
    const startButton = page.getByRole("button", { name: /start/i }).first();
    const startLink = page.getByRole("link", { name: /start/i }).first();

    const hasButton = await startButton.isVisible({ timeout: 3_000 }).catch(() => false);
    const hasLink = await startLink.isVisible({ timeout: 1_000 }).catch(() => false);

    if (!hasButton && !hasLink) {
      // No scenarios published — nothing to test
      test.skip();
      return;
    }

    // Click whichever control is present
    if (hasButton) {
      await startButton.click();
    } else {
      await startLink.click();
    }

    // Should navigate to /lessons/<uuid>, not /lessons/<lesson-slug>
    await expect(page).toHaveURL(/\/lessons\//, { timeout: 15_000 });

    const url = page.url();
    const sessionId = url.split("/lessons/")[1]?.split("?")[0];
    expect(
      UUID_RE.test(sessionId ?? ""),
      `Expected /lessons/<uuid> but got /lessons/${sessionId} — the practice room is linking a lesson ID instead of creating a session`
    ).toBe(true);
  });

  test("lesson player renders after starting a scenario", async ({ page }) => {
    const response = await page.goto("/practice-room");

    if (response?.status() === 404) {
      test.skip();
      return;
    }

    const startButton = page.getByRole("button", { name: /start/i }).first();
    const hasButton = await startButton.isVisible({ timeout: 3_000 }).catch(() => false);
    if (!hasButton) {
      test.skip();
      return;
    }

    await startButton.click();
    await expect(page).toHaveURL(/\/lessons\//, { timeout: 15_000 });

    // Either a form, an instruct card, or a text area must be visible — no error page
    const hasForm = await page.getByRole("form").isVisible({ timeout: 8_000 }).catch(() => false);
    const hasCard = await page.locator(".card").first().isVisible({ timeout: 2_000 }).catch(() => false);
    expect(hasForm || hasCard, "Lesson player should render content, not an error").toBe(true);
  });
});
