/**
 * E2E: Lesson player — golden path and regression guards.
 *
 * Navigates to /lessons/current, which always starts or resumes a lesson.
 * First steps may be 'instruct' type (no text input), so we advance through
 * those before testing answer submission.
 */

import { test, expect } from "@playwright/test";

const MAX_INSTRUCT_ADVANCES = 10;

/** Skip instruct/carousel steps until we reach an exercise with a text input. */
async function advanceToTextStep(page: import("@playwright/test").Page): Promise<boolean> {
  for (let i = 0; i < MAX_INSTRUCT_ADVANCES; i++) {
    const textarea = page.getByLabel("Your answer");
    if (await textarea.isVisible({ timeout: 1_000 }).catch(() => false)) {
      return true;
    }

    // Instruct step: look for "Done" or "Next" button on the card
    const done = page.getByRole("button", { name: /^done$/i });
    const next = page.getByRole("button", { name: /^next$/i });

    if (await done.isVisible({ timeout: 1_000 }).catch(() => false)) {
      await done.click();
    } else if (await next.isVisible({ timeout: 1_000 }).catch(() => false)) {
      await next.click();
    } else {
      break;
    }
  }

  return page.getByLabel("Your answer").isVisible({ timeout: 2_000 }).catch(() => false);
}

test.describe("Lesson player", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/lessons/current");
  });

  test("lesson player page loads without error", async ({ page }) => {
    // Either the form or an instruct card should be visible
    const hasForm = await page.getByRole("form").isVisible({ timeout: 5_000 }).catch(() => false);
    const hasCard = await page.locator(".card").first().isVisible({ timeout: 5_000 }).catch(() => false);
    expect(hasForm || hasCard, "Lesson player should render content").toBe(true);
  });

  test("can reach a text-input step and fill the answer field", async ({ page }) => {
    const hasTextStep = await advanceToTextStep(page);
    if (!hasTextStep) {
      test.skip(); // All steps in this lesson are instruct-only — skip rather than fail
      return;
    }

    const textarea = page.getByLabel("Your answer");
    await textarea.fill("Ik woon in Amsterdam");
    await expect(textarea).toHaveValue("Ik woon in Amsterdam");
  });

  test("submitting an answer shows a feedback section", async ({ page }) => {
    const hasTextStep = await advanceToTextStep(page);
    if (!hasTextStep) {
      test.skip();
      return;
    }

    await page.getByLabel("Your answer").fill("test antwoord");
    await page.getByRole("button", { name: "Submit answer" }).click();

    // Wait for the API round-trip to complete — the button re-enables on both success and error.
    await expect(page.getByRole("button", { name: "Submit answer" })).toBeEnabled({ timeout: 30_000 });

    // Feedback card should appear unless the grading API returned an error.
    const hasFeedback = await page.locator(".card.feedback").isVisible().catch(() => false);
    const hasClientError = await page.locator("p.small").isVisible().catch(() => false);
    expect(hasFeedback || hasClientError, "Submit should produce feedback or an error message").toBe(true);
  });

  test("feedback shows Continue or retry controls", async ({ page }) => {
    const hasTextStep = await advanceToTextStep(page);
    if (!hasTextStep) {
      test.skip();
      return;
    }

    await page.getByLabel("Your answer").fill("test antwoord");
    await page.getByRole("button", { name: "Submit answer" }).click();
    await expect(page.getByRole("button", { name: "Submit answer" })).toBeEnabled({ timeout: 30_000 });

    // After submission either feedback or an error is shown; skip if grading API was unavailable
    const hasFeedback = await page.locator(".card.feedback").isVisible().catch(() => false);
    if (!hasFeedback) {
      test.skip();
      return;
    }

    // After feedback, either "Continue" (success) or "Submit answer" again (retry) is available
    const hasContinue = await page.getByRole("button", { name: "Continue" }).isVisible().catch(() => false);
    const hasSubmit = await page.getByRole("button", { name: "Submit answer" }).isVisible().catch(() => false);
    expect(hasContinue || hasSubmit, "feedback should show Continue or retry Submit button").toBe(true);
  });

  test("regression: explain text is cleared when answer is resubmitted", async ({ page }) => {
    const hasTextStep = await advanceToTextStep(page);
    if (!hasTextStep) {
      test.skip();
      return;
    }

    // Submit first answer
    await page.getByLabel("Your answer").fill("test antwoord");
    await page.getByRole("button", { name: "Submit answer" }).click();
    await expect(page.getByRole("button", { name: "Submit answer" })).toBeEnabled({ timeout: 30_000 });
    const hasFeedback = await page.locator(".card.feedback").isVisible().catch(() => false);
    if (!hasFeedback) { test.skip(); return; }

    // If grader flagged a retry, the "Explain this" button appears — click it
    await page.locator(".feedback-help summary").click();
    const explainBtn = page.getByRole("button", { name: "Explain this" });
    const hasExplain = await explainBtn.isVisible({ timeout: 2_000 }).catch(() => false);

    if (!hasExplain) {
      // This test only exercises the retry path — skip if grader said correct
      test.skip();
      return;
    }

    await explainBtn.click();
    // Wait for explain answer to appear
    await expect(page.locator(".feedback-answer")).toBeVisible({ timeout: 20_000 });

    // Now submit a new answer — this should clear the explain text
    await page.getByLabel("Your answer").fill("Ik woon in Amsterdam en ik werk in Utrecht");
    await page.getByRole("button", { name: "Submit answer" }).click();

    // Feedback reloads — explain answer from previous submission must be gone
    await expect(page.locator(".feedback-answer")).not.toBeVisible({ timeout: 30_000 });
  });
});
