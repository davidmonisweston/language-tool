# Testing plan v2 — pedagogical & technical gaps (handoff to Sonnet)

This extends the v1 testing infrastructure. v1 covered the core scoring/SRS/sequencer logic and a baseline lesson validator. v2 closes the gaps the pedagogical docs assume but no test enforces, and adds coverage for features the original docs didn't anticipate.

**Read these first:**
- `Developer brief for language app.md`
- `curriculum_engine_plan.md`
- `lib/types.ts` — note `LessonStepType` already includes `"conversation"`; pronunciation has no dedicated stepType and is signalled via `pronunciationRef`, `soundCueWord`, `soundCuePhonemeIpa` fields on Exercise
- `lib/conversation-targets.ts` and `lib/azure/pronunciation.ts`
- Existing `scripts/validate-lessons.ts` and `lib/logic.test.ts` to mirror style

---

## How conversation & pronunciation reshape the original doctrines

The pedagogical docs were written before live conversation and Azure Pronunciation Assessment existed. The rules below interpret each original doctrine through that lens — **encode these interpretations, not the literal original wording.**

| Original doctrine | v2 interpretation |
|---|---|
| "Every lesson must include production/transfer" (Doctrine 6) | Satisfied by any of: `production`, `transfer`, `conversation`, OR a `controlled_practice`/`production` exercise with `pronunciationRef` set (spoken production counts) |
| "Production must be followed by a feedback step" (§8.3) | `conversation` exercises have a built-in per-turn grader, so a feedback step is **not** required after them. Required after `production`/`transfer` only. |
| "≥60% of exercises must be productive/recall" (brief §422) | Productive set = `{retrieval, controlled_practice, production, transfer, conversation}` + any exercise with `pronunciationRef`. Receptive set = `{input, comprehension_task, noticing, focus_on_form, reflection, feedback}`. |
| "Four strands balance" (Doctrine 8) | Conversation = meaning-focused output **and** fluency (double-counts). Pronunciation exercises = language-focused (phonological form) **or** fluency depending on context. Requires a `strand` derivation rule, not a new schema field — see Phase 3. |
| "Canonical lesson loop order" (§5.1) | `conversation` is an optional appended final step (after `reflection`). Pronunciation exercises can replace or augment any productive step. Order check applies to the canonical core only. |

If something in the docs contradicts these interpretations, prefer the v2 interpretation — it reflects what the app actually does today. Note any contradictions in your final report rather than silently following the older wording.

---

## Phase 1 — Validator additions (no schema changes)

All additions go in `scripts/validate-lessons.ts` as new rules inside `checkViolations`. Each rule needs a matching test in `scripts/validate-lessons.test.ts` (one passing case + one failing case minimum).

**1.1 Production-step presence**
- Rule name: `missing_productive_step`
- For each lesson: must contain ≥1 exercise where `stepType ∈ {production, transfer, conversation}` OR exercise has a non-empty `pronunciationRef`.
- Violation message: `"Lesson has no production/transfer/conversation/pronunciation exercise"`

**1.2 Canonical step ordering**
- Rule name: `step_order_violation`
- The relative order of canonical step types within a lesson's `exerciseIds` must match `["retrieval", "input", "comprehension_task", "noticing", "focus_on_form", "controlled_practice", "production", "feedback", "transfer", "reflection"]`. Missing steps are fine; out-of-order steps are not.
- `conversation` and any exercise outside the canonical list are ignored for ordering (they may appear anywhere, but conventionally last).
- Violation message names the two step types out of order.

**1.3 Productive ratio ≥60%**
- Rule name: `productive_ratio_below_60pct`
- For each lesson, compute `productive_count / total_exercises` using the productive set from the table above. Reject if <0.6.
- Note: a lesson with only conversation + input would have 1/2 = 50% — flag it. The fix is usually adding retrieval or controlled_practice.

**1.4 Input exercises must have passage/audio/dialogue content**
- Rule name: `input_without_passage_content`
- For each exercise with `stepType === "input"`: require `passageText?.trim()` OR `audioUrl?.trim()` OR `(dialogueLines && dialogueLines.length > 0)`.
- **Expected to fire on ~34 lessons immediately.** Report violations; do NOT fix them as part of this task — the user needs to triage whether passages should be added or whether they're stored elsewhere.

**1.5 Production followed by feedback**
- Rule name: `production_without_feedback_step`
- For each lesson: if `exerciseIds` contains a `production` or `transfer` step, the lesson must also contain a `feedback` step. (Order within the canonical sequence is already covered by 1.2.)
- Exception: lessons whose only "production" step is `conversation` — those are exempt.

**1.6 Prerequisites must resolve**
- Rule name: `unresolved_prerequisite_tag`
- For each lesson's `prerequisiteTags`: each tag must either match another lesson's `id`, a known grammar pattern `id`, or a language item `id`. Read `lib/data.ts` to see what `prerequisiteTags` look like; the resolution rule may need adjusting to match actual data shape.
- If `prerequisiteTags` are always free-text tags (not IDs), skip this rule and add a TODO comment in the validator explaining the data model is too loose to check.

**Verification:** after all 6 rules, run `npm run validate`. Report the violation count broken down by rule. Do not modify lesson content to make any of them pass — the user will triage.

---

## Phase 2 — Unit tests for existing untested behaviors

All in `lib/logic.test.ts`. Read `lib/logic.ts` for current SRS/scoring logic.

**2.1 SRS lapse cascading**
- Test: starting at `consolidation`, two consecutive wrong scores demote to `acquisition` (or stays at floor if already there).
- Test: starting at `acquisition` with 5 consecutive wrong scores stays at `acquisition` (floor doesn't go negative).
- Test: starting at `acquisition`, requires N consecutive correct (find N from the code) to reach `consolidation`. This nails down whether the band-up threshold is symmetric with band-down.

**2.2 Overdue priority kick-in**
- Curriculum plan §9.5: items overdue >14 days get re-prioritised. Check if logic.ts implements this — if yes, test it; if no, add a TODO with a specific note.

**2.3 Mastery state downgrade**
- Test: a can-do statement at `secure` with a recent failed attempt is downgraded to `in_progress` by `computeDashboard` (if mastery logic considers recency — check the code first; if it only uses cumulative scores, document that and skip).

**2.4 Transfer ≠ production context (semantic, not just string equality)**
- Currently the validator only checks `prompt === prompt`. Add to `scripts/validate-lessons.ts` a stricter check: the **first 5 content words** of `transfer.prompt` (after stripping common openers like "Schrijf", "Beschrijf", "Vertel") must not be identical to those of `production.prompt`. This catches near-duplicates like "Schrijf over je weekend" vs "Schrijf over jouw weekend".
- Add a test for the new check in `scripts/validate-lessons.test.ts`.

**2.5 Error-tag assignment**
- `scoreVariantAttempt` returns `correct: boolean, reason?: string` today. Read the function to see whether it also tags errors. If yes, test that "ik koop schoen" (singular instead of plural) tags as `vocabulary` or `spelling` not `word_order`. If error tagging isn't implemented in scoring, document the gap with a TODO.

**2.6 Conversation target completion (lib/conversation-targets.ts)**
- Currently the only function is `getConversationTargetPhrases`. Write a test:
  - Returns deduped phrases from item IDs
  - Strips trailing `.!?`
  - Filters empty strings
  - Returns `[]` for unknown item IDs

**2.7 Pronunciation result thresholds**
- Read `lib/azure/pronunciation.ts` for `assessPronunciation`. Identify any pure helper that maps a raw Azure score to a pass/fail or a `correctnessScore` for `Attempt`. If such a helper exists, test threshold boundaries (e.g. accuracy 79 vs 80 if 80 is the threshold). If the entire function is one big I/O call with no pure helper, extract a `scoreToOutcome(score, thresholds)` helper and test that.

---

## Phase 3 — Schema additions for stronger checks (medium-effort)

Each item here requires a schema field. Don't do these unless Phase 1 and 2 pass.

**3.1 Add `strand` derivation rule (no schema change)**
- Don't add a `strand` field to Exercise — derive it from `stepType` + `interactionMode` + `pronunciationRef`.
- Pure function in `lib/logic.ts`:
  ```ts
  export type Strand = "meaning_input" | "meaning_output" | "language_focused" | "fluency";
  export function exerciseStrands(ex: Exercise): Strand[]
  ```
- Mapping (encode exactly this — derived from the v2 interpretation table):
  - `input`, `comprehension_task` → `["meaning_input"]`
  - `production`, `transfer` → `["meaning_output"]`
  - `conversation` → `["meaning_output", "fluency"]` (double-count)
  - `noticing`, `focus_on_form` → `["language_focused"]`
  - `controlled_practice` → `["language_focused"]` (unless `pronunciationRef`, then add `"fluency"`)
  - `retrieval` → `["fluency"]`
  - exercise with `pronunciationRef` (any stepType) → also add `"language_focused"`
  - `feedback`, `reflection` → `[]` (uncounted)
- Add unit tests covering each branch.

**3.2 Validator: four-strands balance per lesson**
- New rule `four_strands_imbalance`.
- For each lesson, compute strand counts using `exerciseStrands`. Each strand contributes 1 unit per exercise per strand it belongs to (so a conversation exercise contributes 1 to `meaning_output` and 1 to `fluency`).
- Flag if any strand share drops below 10% or exceeds 50% of total strand units.
- Expected to fire on many lessons initially. Report, don't fix.

**3.3 B1 vocabulary pairing**
- New rule `b1_isolated_vocabulary`.
- For each lesson where `cefrBand === "B1 Bridge"`: for each exercise in the lesson, check `targetItemIds`. If any item has `cefr === "B1"`, the same exercise must include ≥1 item with `cefr ∈ {"A1", "A2"}`.
- This catches abstract B1 vocab introduced without familiar anchor.

**3.4 B1 new-item cap per lesson**
- New rule `b1_too_many_new_items`.
- For each B1 lesson: count distinct items in `lesson.itemIds` with `cefr === "B1"` whose `introducedAt` matches this lesson (or use a simpler proxy: count distinct B1 items in `targetItemIds` across the lesson's exercises). Cap at 5.

---

## Phase 4 — Conversation & pronunciation feature tests

These exercise the new technical capabilities the original docs didn't cover.

**4.1 Conversation grader output parsing**
- Read `lib/openai/conversation.ts` and `app/api/conversation/grade/route.ts`. Identify the function that parses the grader's JSON response into a structured turn result. Extract or test it directly.
- Tests: well-formed grader output parses; malformed JSON falls back gracefully; missing fields don't crash.

**4.2 Conversation turn → required-word coverage**
- If there's logic mapping a user's turn against `conversationConfig.requiredWords` to track which targets have been hit, test it. Look in `lib/openai/conversation.ts` or `components/conversation-player.tsx` for this logic.
- If the logic lives in the React component only (not pure), extract a pure helper `hitRequiredWords(turnText, requiredWords): string[]` and test it.

**4.3 Azure pronunciation → Attempt score mapping**
- Test the threshold helper from 2.7 with realistic Azure score shapes (read `PronunciationResult` in `lib/types.ts`).
- Test: a `PronunciationResult` with `scores.accuracy < threshold` produces `correctnessScore` below the success threshold and `targetError ≠ "none"`.

**4.4 Pronunciation exercise progression**
- The pronunciation-sounds lesson has its own structure. Verify it doesn't violate Phase 1 rules (productive ratio, ordering) — it likely needs an exemption. If it does, add the exemption to the validator with a TODO explaining why.

---

## Order of execution

Phases are listed in dependency order. Do **Phase 1 first** — it's the highest-value, lowest-risk batch and will surface the most data quality issues immediately. Phase 2 is independent and can be done in parallel.

Phase 3 depends on data shape decisions — pause after 3.1 and report the strand counts back to the user before extending the validator (3.2). The user may want to adjust thresholds before lessons get flagged en masse.

Phase 4 depends on reading code that may not have clean extraction points; report what's feasible vs. what would need a refactor.

---

## Acceptance

For each phase, the deliverable is:

1. New rules added to `scripts/validate-lessons.ts` (with matching tests in `validate-lessons.test.ts`)
2. New unit tests in `lib/logic.test.ts`
3. **Final test count and validator violation count, broken down by rule**
4. List of any rules that were not feasible to implement, with a short explanation
5. No lesson content edits — violations are reported, not fixed (user will triage in a separate session)

`npm run check` should pass for typecheck/lint/test but may exit non-zero on validator violations — that's expected for this PR.

---

## Constraints

- No new dependencies
- No schema changes to `lib/types.ts` (Phase 3.1 explicitly derives from existing fields)
- No edits to lesson content in `lib/data.ts` (other than minimal fixture exports if needed)
- Pre-commit hook stays in place — the commit at the end of this work may need `git commit --no-verify` if validator violations are intentionally being left for triage. **Ask the user before committing with `--no-verify`.**
- Document anything in `CLAUDE.md` that future sessions should know (e.g. the v2 doctrine interpretations table — copy it in)
