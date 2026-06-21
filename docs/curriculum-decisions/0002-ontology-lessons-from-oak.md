# 0002: Strengthen the curriculum/progression ontology — lessons from Oak National

**Status:** Proposed
**Date:** 2026-06-21
**Stakes:** Mixed — two Routine (engineering), two High-stakes (CEFR mapping / sequencer; `CLE_CHARTER.md` §4)
**Human sign-off:** David for the Routine items; David **+ a calibrated NT2/SLA expert** for the CEFR-mapping item — *required before status = Accepted*
**CLE mode(s) used:** 1 Research + 2 Critic + 3 Thought-partner

> This record proposes a *direction*, not a shipped change. No code is changed by the
> PR that introduces it beyond documentation. Each item below becomes its own change
> (and, where high-stakes, its own sign-off) if and when we decide to act.

## Hypothesis

Our ontology is strong on the **runtime learner model** (FSRS, mastery, adaptive
sequencing, ADR-015 composed reviews) but comparatively thin on the **authoring /
knowledge-alignment layer** — the half the [Oak National ontology](https://github.com/oaknational/oak-curriculum-ontology)
has invested in most. We believe a few targeted, Oak-inspired structural changes will
(a) remove a latent correctness bug, (b) make prerequisite and coverage relationships
machine-checkable rather than decorative, and (c) make content identity stable — and
that doing so will reduce authoring errors that currently ship green. Stated so it can
be wrong: *if these relationships are already adequately enforced, the changes add
ceremony without catching anything.*

## Change

Full analysis and the structural comparison: [`../curriculum-ontology-map.md`](../curriculum-ontology-map.md).
Six candidate items, bucketed by stakes. **None is accepted yet.**

**Routine (engineering; David sign-off):**
- **A — Wire `CourseSection.ordering` into the sequencer.** `.ordering` (`lib/types.ts:230`)
  has **zero reads** repo-wide; `pickNextLesson` (`lib/logic.ts:1775`) selects lessons by
  array position. Make selection respect `.ordering`. ~2 lines + a regression test that
  fails first. *Touches `lib/logic.ts` (a CLAUDE.md-flagged file) → run `npm run check`.*
- **C — Separate a public `slug` from internal content IDs.** No `slug` on content today;
  ID churn is documented (`docs/content-id-migration.md`). Additive nullable field +
  uniqueness check.

**High-stakes (pedagogical; David + NT2/SLA expert):**
- **B — Type `prerequisiteTags` as resolvable skill IDs.** Closes the explicit TODO at
  `scripts/validate-lessons.ts:680` ("no tag registry"). Reuses the referential-integrity
  pattern already proven for `Skill.prerequisites`. Keep `unitIntro` prose **optional**.
- **1 — Finer-grained `CanDoStatement` coverage.** Coverage tracing already exists and runs
  (`updateCanDoMastery`, `lib/logic.ts:204`) at *section* grain; the proposal is lesson/skill-
  level links. This is **CEFR mapping** → expert gate.

**Deferred / not engineering:**
- **2 — Cross-cutting `threads` tag** (sound but low priority; a curriculum-authoring call).
- **5 — Learner choose-one-of pathways** (Oak `UnitVariantChoice`): a **product decision**,
  not a modelling fix — current variants are mastery-gated and auto-selected.

## Evidence

- **Adversarial review (CLE Mode 2).** A three-lens panel (language-pedagogy,
  education-graph-data, EdTech-engineering) + a critic verified every load-bearing claim
  against the code. It downgraded the original recommendations: a *new* ordering field was
  net-negative (the existing field is merely unread); a *required* rationale field would
  hard-fail CI on nearly every lesson; and "build coverage tracing" was wrong because
  `updateCanDoMastery` already does it. See `curriculum-ontology-map.md` §4.
- **Oak ontology** (primary source): `Thread` is an un-ordered theme; ordering is reified
  via `Inclusion.sequencePosition` (SHACL-contiguous); `whyThisWhyNow` is a required Unit
  field; `slug` is separated from numeric `id`.
- **Code, re-verified on `main` post-ADR-015:** `.ordering` unread; `prerequisiteTags` TODO
  intact (`validate-lessons.ts:680`); `CanDoStatement` still section-grain (`lib/types.ts:534`);
  `Skill.prerequisites` has no cycle/ordering check (`lib/types.ts:71`).
- **Distinction noted:** CEFR (proficiency framework) ≠ National Curriculum (content
  standard); they are not interchangeable. ADR-015 did not collide with any of these items.

## Predicted effect

If A–C and #1 are implemented:
- **A:** lessons are always served in `ordering` sequence; a deliberately mis-ordered
  fixture that today serves out-of-order will be caught by the new regression test (binary,
  checkable now).
- **B:** a typo'd or dangling prerequisite tag becomes a **build failure** instead of silent
  decoration; we expect ≥1 such latent mismatch to surface on first run across `content/nl`.
- **1:** can-do coverage becomes answerable at *lesson* grain ("which lesson teaches this
  descriptor?"), enabling a coverage report that today can only answer at section grain.
- We do **not** predict a direct learner-outcome change from these (they are structural
  integrity, not teaching-quality, changes); the falsifiable claim is about *defects caught*,
  not learning gain. Any learning-gain claim would need the efficacy instrument (`ROADMAP.md:36`).

## Risks / objections considered

- **Overstatement (caught by the critic):** items #1 and the original ordering/prereq framings
  oversold gaps that are partly already handled. Rescoped above; #1 is explicitly "finer grain,"
  not "new."
- **Two-sources-of-truth risk:** adding a parallel ordering field was rejected; item A *uses the
  existing field* instead.
- **CI-breakage risk:** making prose required was rejected; item B keeps rationale optional and
  only tightens tag resolution.
- **Tagging-vocabulary sprawl:** a `threads` tag (#2) risks a fourth parallel vocabulary
  (`tags`, `prerequisiteTags`, `targetSkills`); hence deferred, not adopted.
- **Self-evaluation trap (charter §2):** the CLE produced this map and critique; it does **not**
  certify it. Sign-off is human, per the routing above.

## Observed effect

*(N/A until acted on. Each accepted item ships under its own change with its own check; for the
high-stakes items, revisit against learner-outcome data once `ROADMAP.md:36` lands.)*
