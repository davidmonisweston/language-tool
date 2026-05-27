# ADR-013: Tiered scenario variants

**Status:** Accepted
**Date:** 2026-05-27

## Context

ADR-012 established `scenario_attempt` lessons as the surface for real-world communicative practice. Each scenario (e.g. `nl.scenario.huisarts`) initially had exactly one authored lesson at B1 difficulty. This created two pedagogical problems:

1. **No accessible entry point for early learners.** An A2 learner who can say "ik heb koorts" but does not yet know "ik heb last van" was dropped straight into B1 phrasing and failed the cold attempt — pedagogically demoralising and a poor signal for the diagnostic pipeline (errors looked like skill gaps when the real issue was vocab tier mismatch).
2. **No upward stretch for stronger learners.** A learner who had mastered every Tier 1/2 chunk in the scenario kept getting the same lesson on repeat with no introduction of specialist (Tier 3) vocabulary they were ready for.

The system already had tier gating (`getUnlockedVocabTier`) for chunk *selection within a lesson*, but the lesson itself was a single authored artefact with no way to express "this is the easy version" vs "this is the advanced version" of the same scenario.

User constraint set during planning: pedagogy fidelity over engineering elegance — every step must remain hand-authored, and the validator + Haiku sense-check must continue to apply unchanged.

## Decision

A scenario becomes a **scenario family**: one `Scenario` definition, one shared chunk pool, and N ordered `scenario_attempt` lessons of progressively higher difficulty. Two additive optional fields express the ordering:

1. **`Lesson.scenarioVariantOrder?: number`** — position in the family (1..N). Absent = legacy single-variant scenario; the practice-room router falls back to picking the only lesson.
2. **`ScenarioChunk.introducedInVariant?: number`** — which variant first introduces this chunk. Absent = treated as variant 1. Allows authors to add Tier 3 vocabulary to the chunk pool without breaking the Tier balance of variant 1.

**Variant selection — `pickScenarioVariant(state, userId, scenarioId)` in `lib/logic.ts`:**

```
1. variants = lessons sorted by scenarioVariantOrder ascending
2. completedCount = learnerScenarioProgress.completions for this scenario
3. For each variant v in order:
     advance if completedCount >= v AND
              avg production >= 0.6 on chunks where introducedInVariant <= v
4. Return min(current, maxVariant)
```

A learner advances up the ladder only when they have **both completed the current variant once and reached production ≥ 0.6** on the chunks introduced up to it. The 0.6 threshold reuses `getUnlockedVocabTier`'s threshold for consistency.

**Wiring:**

- `app/(app)/practice-room/page.tsx` groups scenario_attempt lessons by `scenarioId`, calls `pickScenarioVariant` per family, and renders **one tile per family** with the variant the learner should currently attempt. Tile copy displays `variant N of M` when N > 1.
- `chooseNextExercise`'s `scenario_continue` branch calls `pickScenarioVariant` and populates the new `NextExercise.lessonId` and `NextExercise.variantOrder` fields, so the dashboard "Recommended next" card links directly to the right variant.

**Reference application — huisarts ladder (first implementation):**

| Variant | Title | CEFR | Chunk tiers introduced |
|---|---|---|---|
| 1 | At the GP: a simple complaint | A2 | Tier 1 (`ik heb koorts`, `mijn voet doet pijn`, `ik ben verkouden`, `ik voel me niet goed`) |
| 2 | At the GP: booking an appointment | B1 | Tier 1–2 (existing 6 chunks: `afspraak maken`, `last van hoofdpijn`, `er al een week last van`, `gaat maar niet over`, `waarmee kan ik u helpen`, `kunt u dat herhalen`) |
| 3 | At the GP: referral and test results | B1 | Tier 2/3 (`doorverwijzing naar de specialist`, `uitslag bespreken`, `recept ophalen`, `bloedonderzoek`) |

`borrel` and `familie_diner` remain single-variant for now — the data model and sequencer support them being expanded later without further schema work.

## Consequences

### Positive
- Real progression: A2 learners get a v1 they can actually succeed at; strong B1 learners get a v3 with specialist vocabulary.
- Authorial control over pedagogy is preserved: every variant is a hand-authored 9-step lesson; no runtime composition.
- Validator + Haiku sense-check apply to each variant unchanged.
- All existing scenario data continues to work — `scenarioVariantOrder` and `introducedInVariant` are optional, with sensible defaults.
- Variant selection is deterministic and reuses existing data (`learnerScenarioProgress.completions`, `LearnerChunkProgress.production`, `Lesson.scenarioVariantOrder`, `ScenarioChunk.introducedInVariant`). No new mastery semantics.
- The "see v1 first" rule guarantees newcomers always experience the scenario shape before being promoted, even if they imported strong production scores from elsewhere.

### Negative / Trade-offs
- Authoring cost scales with the number of variants — three variants is roughly three lessons + three chunk sub-pools.
- A learner who completes v1 without mastering its chunks loops back to v1 next session. The intent is that the repair drill + focus-on-form steps fill the gap, but it could feel like grinding if the learner repeatedly fails the same chunks.
- The advance rule uses production mastery only, not recognition. A learner with strong recognition but weak production still grinds on v1 — intentional, because variants 2+ assume production fluency on lower chunks.

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Runtime-composed lessons (chunk pool + lesson shell, exercises generated per-learner) | Loses authorial control over Dutch naturalness and pedagogy quality. Haiku sense-check has nothing to anchor against if exercise content changes per learner. High engineering complexity for a problem with a simpler authoring solution. |
| Adapt prompts within a single lesson based on learner state | Same authorial-control concern, plus much harder to test deterministically. The validator can't verify a prompt that morphs at runtime. |
| Completion-only advance rule (advance after one completion, ignore mastery) | A learner who got through v1 by stumbling could be promoted to v2 with under-learned chunks. Sets them up to fail v2 — exactly the demoralisation v1 was added to prevent. |
| Tier-mastery-only advance rule (advance whenever chunk mastery ≥ 0.6, regardless of completions) | A strong learner who imported scores from elsewhere would skip v1 entirely and miss the scenario shape, defeating the "see the situation arc first" intent. |
| CEFR-band-only gating (`if learner.cefrBand >= variant.cefrBand`) | Doesn't use chunk-level mastery, which is the better signal here. CEFR band moves slowly and globally; chunk mastery moves per-scenario and per-week. |

## Enforcement

- **Types:** `Lesson.scenarioVariantOrder?` and `ScenarioChunk.introducedInVariant?` are typed as `number` — TypeScript catches misuse.
- **Validator rules** (added to `checkScenarioViolations` in `scripts/validate-lessons.ts`):
  - `scenario_family_non_contiguous_variants` — variant orders within a family must form a 1..N sequence (no gaps, no duplicates).
  - `scenario_family_cefr_decreases` — `cefrBand` must be non-decreasing as variantOrder rises.
  - `scenario_family_v1_missing_low_tier` — every family's variant 1 must introduce at least one Tier 0/1 chunk.
  - `scenario_family_chunk_orphaned_variant` — chunks cannot reference a variant beyond the highest authored one.
- **Selection invariant:** `pickScenarioVariant` is the single decision point for variant selection — both the practice-room tile router and `chooseNextExercise`'s scenario_continue branch must call it. Components and API routes must not re-implement variant selection.
- **Test coverage:** `lib/logic.test.ts` covers `pickScenarioVariant` (no progress → v1; CEFR alone doesn't advance; completion + mastery → next variant; clamps at max; legacy single-lesson scenarios → 1). `scripts/validate-lessons.test.ts` covers each family rule with passing and failing fixtures.
