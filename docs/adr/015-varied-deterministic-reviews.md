# ADR-015: Varied, item-centric reviews (Phase 1, deterministic)

**Status:** Accepted
**Date:** 2026-06-19

## Context

When an item falls due under FSRS-5 (ADR-004), the sequencer currently routes the learner back through the **whole original lesson, verbatim**. The path:

1. `pickNextLesson` (`lib/logic.ts:1657`) collects due/failed reviews, finds the published lessons whose `itemIds` overlap the due set, sorts by overlap count, and returns the top one with `isReview: true`.
2. `startLesson` (`lib/logic.ts:1716`) stores that `lessonId` on the `LessonSession`, carrying the `isReview` flag.
3. `getSessionView` (`lib/logic.ts:1783`) builds the exercise list straight from `lesson.exerciseIds` — **the `isReview` flag has no effect on what is shown**.

So "review" means "re-do the exact lesson, same exercises, same order, same prompts." This is pedagogically wrong by the project's own standards and the learner has flagged it as boring:

- **It contradicts our own transfer rule.** The validator already enforces that a `transfer` step differ from its `production` step by ≥5 content words (`scripts/validate-lessons.ts`) — we deliberately never make a learner reproduce the same sentence *within* a lesson, yet the review path makes them reproduce the *entire* lesson.
- **Transfer-appropriate processing / cue-dependence.** Re-presenting the identical cue lets the learner re-emit a memorised surface string bound to that prompt, rather than retrieve the item. Bjork's varied-retrieval principle and our transfer rule both say: change the context.
- **Desirable difficulty.** Massed, identical repetition is low retrieval effort and yields weak storage gains relative to effortful retrieval from a new angle.
- **It re-trains the wrong thing.** `research/final_report.md`'s headline finding is the recognition→production gap: learners "recognise but can't recall under pressure." Replaying an answered prompt rehearses recognition of the answer. Reviews are exactly where novel retrieval should be pushed.

The data to do better already exists: most items appear in `targetItemIds` of **several** authored exercises across lessons (retrieval warm-ups, controlled practice, transfers), each item carries TTS audio, and each `reviewSchedule` carries FSRS `stability`/`status`/`timesSeen`. Phase 1 exploits this **without any LLM generation and without authoring new content** — keeping reviews fully deterministic and unit-testable, consistent with the testing-discipline rules in `CLAUDE.md`. (Generative review items and cumulative micro-scenarios are deliberately out of scope; see *Alternatives* and the phased note.)

User constraint set during planning: **Phase 1 is deterministic only** — no runtime LLM authoring — so the validator and existing unit tests remain the complete safety net.

## Decision

Reviews become **item-centric and varied**: instead of replaying one lesson, a review session is **composed** from existing exercises selected per due item, interleaved across lessons, with the retrieval format escalating by the item's FSRS state. Three additive pieces:

### 1. `composeReviewExercises(state, userId, dueItemIds)` — new pure function in `lib/logic.ts`

Returns an ordered `string[]` of exercise ids (the review composition). Algorithm:

```
1. dueItems = dueItemIds, ordered by reviewSchedule.dueAt ascending (most overdue first),
   capped at REVIEW_SESSION_MAX (e.g. 7 — the retrieval-warm-up size).
2. For each due item X:
   a. pool = all published exercises E where X ∈ E.targetItemIds
            AND E.stepType ∈ SELF_RATING_STEP_TYPES        (see invariant below)
   b. band = formatBand(schedule.status, schedule.stability)   (see §2)
      preferred = exercises in pool whose stepType ∈ band
      candidates = preferred.length > 0 ? preferred : pool
   c. pick = candidates rotated by schedule.timesSeen, skipping the exercise
            served last review for X if an alternative exists (anti-repeat)
   d. if pool is empty → fall back to the item's origin exercise (current behaviour)
3. Interleave: emit one graded exercise per due item, mixing items/lessons
   (no two consecutive exercises from the same origin lesson where avoidable).
```

**Invariant — pool restricted to `SELF_RATING_STEP_TYPES`** (`retrieval`, `controlled_practice`, `production`, `transfer`; ADR-005). These are exactly the step types whose self-rating feeds FSRS. Restricting the review pool to them guarantees every composed exercise produces a valid grade for the item it reviews — we never grade an item's schedule off an `input`/`comprehension_task` step that ADR-005 says is comprehension-ease, not recall.

**Determinism.** Selection is a pure function of persisted state (`reviewSchedule.timesSeen`, `.stability`, `.status`, `.dueAt`, and exercise content). No randomness, no clock beyond the already-computed due set. Fully reproducible in tests.

### 2. `formatBand(status, stability)` — desirable-difficulty ladder

Maps FSRS state to a preferred retrieval format, so review *difficulty* tracks memory strength (expanding retrieval):

| FSRS state | Band (preferred stepTypes) | Rationale |
|---|---|---|
| `failed` / lapsed, or low stability | `retrieval`, `controlled_practice` | Cued recall / cloze — rebuild a weak trace before demanding free output. |
| mid stability | `controlled_practice`, `production` | Constrained → semi-free production. |
| high stability | `production`, `transfer` | Free production / use in a **new** context — the durable, generative end. |

The thresholds reuse the existing stability semantics (interval ≈ stability days) rather than inventing new mastery cutoffs. When the preferred band has no authored exercise for the item, selection falls back to the rest of the pool — variety and escalation are best-effort, never blocking.

### 3. Persisted composition + honoured render path

- **`LessonSession.reviewExerciseIds?: string[]`** — new optional field. Populated by `startLesson` when `isReview` is true, by calling `composeReviewExercises`. Absent for normal lessons.
- `pickNextLesson` is **unchanged** in its review-vs-new-content decision (reviews still always win when due — no session-count gate). It still returns an anchor `lessonId` (the highest-overlap lesson) for labelling/back-compat.
- **`selectSessionExercises(state, session)`** is the single playback-resolution helper: returns the composed set when `reviewExerciseIds` is present (filtering ids that no longer resolve, falling back to the anchor lesson when the composition is empty/stale), else the lesson's own steps. **Every consumer that walks a session's steps routes through it** — `getSessionView` (render), `computeAdvance` (step advance + completion length), `jumpToStep` (navigation), and the dashboard step counter — so the rendered list, the advance index, and "step N of M" can never disagree. `languageItems` continues to derive from the resolved exercises' `targetItemIds`.
- **Step-order validation is skipped for review sessions.** `CANONICAL_LESSON_STEP_ORDER` describes an authored lesson arc; a composed cross-lesson review set is not a canonical lesson and the player must not enforce that order on it.
- On submit, the existing path updates the FSRS schedule for the exercise's `targetItemIds` — unchanged, and now valid by the §1 invariant.

### Interaction-mode rotation (bounded, in scope)

For `retrieval`/`controlled_practice` items whose underlying `LanguageItem` already has TTS audio, the composer may rotate `interactionMode` among the modes the item already supports (`read_write` ↔ `listen_type` ↔ `speak_response`) using the same `timesSeen` rotation. This adds variety from data that already exists, with no new prompt authoring. **Direction-flipping (NL→EN ↔ EN→NL) is explicitly deferred** — synthesising a reversed prompt/expectedOutputs is content generation and belongs to a later generative phase, not deterministic Phase 1.

## Consequences

### Positive
- Reviews stop being verbatim replays: a due item is retrieved through a *different* authored exercise, in a *new* context, at a difficulty matched to its memory strength — directly addressing the boredom complaint and the recognition→production gap.
- Interleaving across lessons (Bjork) replaces "re-do one whole lesson," which both varies the session and is better for retention.
- Zero new authored content and zero LLM calls — fully deterministic, cheap, and unit-testable; the existing validator + tests remain a complete safety net.
- Small, additive blast radius: one new pure function, one optional session field, one branch in `getSessionView`. `pickNextLesson`'s scheduling decision and the FSRS math are untouched.
- The `SELF_RATING_STEP_TYPES` invariant means the change cannot corrupt the scheduler — every graded review still feeds FSRS the kind of signal ADR-005 intends.

### Negative / Trade-offs
- **Variety is bounded by authored coverage.** An item that appears in only one exercise falls back to replaying it — no worse than today, but no better until more exercises target it or Phase 2 (generative) lands. A validator *metric* (not a hard rule) could report items with thin review coverage.
- **`reviewExerciseIds` must stay consistent across content edits.** If an exercise id in a persisted composition is deleted, `getSessionView` must filter missing ids (same defensive posture as the existing step-index clamp) and tolerate a shortened set.
- Composed sessions have no canonical step arc, so any UI that assumes lesson-shaped progress (e.g. "step 3 of 7: noticing") must read length from the composition, not the anchor lesson.
- Format escalation is only as granular as the authored stepType mix per item; the ladder degrades gracefully to "any pool exercise" rather than guaranteeing a transfer-level review for every strong item.

## Alternatives Considered

| Alternative | Why Rejected (for Phase 1) |
|---|---|
| Keep verbatim replay | The status quo; the problem being fixed. |
| LLM-generate a fresh review item per due item | The most novel-feeling option, but non-deterministic, adds cost/latency, and **bypasses `validate-lessons.ts`** — it needs a Haiku sense-check guardrail and caching before it's safe. Deferred to Phase 2 by explicit user scoping. |
| Cumulative micro-scenarios (bundle due chunks into a `conversation`/`transfer` via the chunk-SRS engine, ADR-012/013) | Highest production value and best for the recognition→production gap, but a large change touching the scenario engine. Deferred to Phase 3. |
| Just shuffle the existing lesson's exercise order | Still the same prompts and same cues — does not address cue-dependence or the transfer principle; cosmetic. |
| Reverse-direction (NL→EN) prompts generated on the fly in Phase 1 | Synthesising reversed prompt/expectedOutputs is content generation; not deterministic-authored content. Folded into the generative phase. |
| Surface the existing standalone `ReviewQueue` self-rating UI as the main review | It's pure self-graded recall with no production or context variety — trades one monotonous format for another and sidesteps the production gap. |

## Enforcement

- **Types:** `LessonSession.reviewExerciseIds?: string[]` typed in the single types file (ADR-002); `composeReviewExercises` and `formatBand` typed against `Exercise` / `ReviewSchedule`.
- **Selection invariant:** `composeReviewExercises` is the single decision point for review *composition* — `startLesson` is its only caller. All *playback* resolution goes through `selectSessionExercises` (render, advance, jump, dashboard count); no component or API route re-composes or re-resolves a session's step list independently.
- **`SELF_RATING_STEP_TYPES` invariant** is asserted in a unit test: every exercise the composer can emit has a stepType in that set (origin-exercise fallback included), so no review can grade an item off a non-self-rating step.
- **Test coverage (`lib/logic.test.ts`):**
  - picks an *alternative* exercise when the item appears in more than one;
  - falls back to the origin exercise when it appears in only one;
  - restricts the pool to `SELF_RATING_STEP_TYPES`;
  - `formatBand` returns the recall band for `failed`/low-stability and the production/transfer band for high-stability items, and selection honours it when available;
  - interleaves multiple due items, one graded exercise each, capped at `REVIEW_SESSION_MAX`;
  - anti-repeat rotation is deterministic across successive reviews (advances with `timesSeen`);
  - `getSessionView` builds from `reviewExerciseIds` when present and filters ids missing after a content edit;
  - submitting a composed review exercise updates the FSRS schedule for the intended `itemId`.
- **Coverage metric (optional, non-blocking):** a `validate-lessons.ts` report listing items whose review pool (exercises in `SELF_RATING_STEP_TYPES` targeting them) has size 1, to guide future authoring toward more varied reviews.

## Phasing note

This ADR is **Phase 1 of a three-phase review redesign**. Phase 2 (LLM-generated review items, Haiku-gated and cached) and Phase 3 (cumulative micro-scenario reviews via chunk-SRS) are out of scope here and will get their own ADRs if pursued. Phase 1 is designed to stand alone and to be the substrate both later phases build on (item-centric composition + honoured `isReview` render path).
