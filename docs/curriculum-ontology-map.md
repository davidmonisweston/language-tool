# Curriculum & progression ontology — map, and a comparison with Oak National

**Status:** Reference (living). **Date:** 2026-06-21.
**Companion decision record:** [`curriculum-decisions/0002-ontology-lessons-from-oak.md`](curriculum-decisions/0002-ontology-lessons-from-oak.md) — the *proposed* changes that come out of this map (none accepted yet).

This document does two things:

1. Maps the data-structure ontology this project uses for language **curriculum** and learner **progression** — the entities, how they nest, and the controlled vocabularies.
2. Compares that ontology with the [Oak National curriculum ontology](https://github.com/oaknational/oak-curriculum-ontology) (`data/subjects/languages`) and records what — after an adversarial review — is genuinely worth borrowing.

It is **reference material**, not a decision. Every proposed change lives in decision record 0002 in `Proposed` status, awaiting the sign-off the CLE charter (§4) requires.

---

## 0. The two systems are solving different problems

This is the single most important framing, and the easiest thing to get wrong.

- **This project is a runtime learning *engine*.** It models content *and a live learner*: sessions, attempts, FSRS spaced-repetition schedules, per-skill/scenario/chunk mastery, adaptive next-step selection, grading, and misconception repair. Expressed in TypeScript types (`lib/types.ts`) + a Supabase schema (`supabase/schema.sql`), policed by build-time validators (`scripts/validate-lessons.ts`, `scripts/check-architecture.ts`).
- **Oak's ontology is a static curriculum-design *knowledge graph*** for teachers/authors, aligned to the English National Curriculum and exam boards (KS2–KS4, GCSE). Expressed as a W3C semantic-web ontology (RDF/OWL/SKOS/Turtle), validated by SHACL shapes. **It has no learner model at all** — no progress, scheduling, or grading.

So the comparison is *teaching engine* (our strength) vs *curriculum-design blueprint* (Oak's strength). Lessons flow mostly one way: from Oak's authoring/knowledge-alignment layer into ours.

---

## 1. This project's ontology

### 1.1 Content layer (what is taught)

```
CoursePhase → CourseSection → Lesson → Exercise (typed by LessonStepType)
                                  ├─ LanguageItem    (itemIds / targetItemIds)
                                  └─ GrammarPattern  (grammarPatternIds)
Skill (prerequisite graph)  ⟂  Scenario → ScenarioChunk
```

| Entity | File:line | Role |
|---|---|---|
| `CourseSection` | `lib/types.ts:225` | Unit/module; carries `cefrBand`, `phase`, and an explicit `ordering: number` (`lib/types.ts:230`). |
| `Lesson` | `lib/types.ts:434` | Ordered sequence of steps; `exerciseIds[]`, `itemIds[]`, `targetSkills[]`, `prerequisiteTags[]` (`:444`), optional `unitIntro`. |
| `Exercise` | `lib/types.ts:262` | One interactive task, typed by `LessonStepType`; `targetItemIds[]`, `skillId`, `scoringMode`. |
| `LanguageItem` | `lib/types.ts:236` | Vocabulary/phrase atom (lemma, pos, CEFR, tags). |
| `GrammarPattern` | `lib/types.ts:253` | Grammar rule with `prerequisiteIds[]`. |
| `Skill` | `lib/types.ts:63` | Capability node; **`prerequisites: string[]`** (`:71`) — a dependency graph of skill IDs. |
| `Scenario` / `ScenarioChunk` | `lib/types.ts:90` / `:77` | Communicative situation and its reusable phrases (vocab-tiered, SRS-tracked). |

**Controlled vocabularies:** `CEFRBand` (Intro → A1 Review → A2 Consolidation → B1 Bridge), `LessonStepType` (retrieval, input, noticing, focus_on_form, controlled_practice, production, feedback, transfer, reflection, conversation, instruct), `SkillCategory`, `ScenarioChunkType`, `ErrorType`, `MasteryStatus`.

### 1.2 Progression / SRS layer (how a learner advances) — **updated for ADR-015**

> ⚠️ This section supersedes the pre-ADR-015 understanding. Reviews are **no longer** a verbatim replay of the original lesson.

| Entity / function | File:line | Role |
|---|---|---|
| `ReviewSchedule` | `lib/types.ts:506` | FSRS-5 state per item (`status`, `stability`, `difficulty`, `dueAt`). |
| `LearnerSkill/Scenario/ChunkProgress` | `lib/types.ts:567`–`603` | Per-learner mastery (0–1) by skill, scenario, and chunk (recognition vs production). |
| `LessonSession` | `lib/types.ts:455` | Active session; now carries **`reviewExerciseIds?: string[]`** (`:468`, ADR-015). |
| `pickNextLesson` | `lib/logic.ts:1775` | Sequencer: due reviews → band lessons → stretch → fallback. Selects by **array position**, not `CourseSection.ordering`. |
| `composeReviewExercises` | `lib/logic.ts:1689` | **(ADR-015)** Builds an item-centric review set across lessons instead of replaying one. |
| `formatBand` | `lib/logic.ts:1666` | **(ADR-015)** Maps FSRS `status`/`stability` to a desirable-difficulty retrieval ladder. |
| `selectSessionExercises` | `lib/logic.ts:1755` | **(ADR-015)** Single playback resolver: composed review set when present, else the lesson's own steps. |
| `updateCanDoMastery` | `lib/logic.ts:204` | Rolls up `CanDoStatement` mastery from `linkedSectionIds`. |

### 1.3 Supporting / meta layer (constraints)

ADRs in `docs/adr/` (15 of them), the ~61-rule content validator (`scripts/validate-lessons.ts`) including the **four-strands balance** check (`four_strands_imbalance`, `:724`), the architecture checker (`scripts/check-architecture.ts`), and — new this cycle — the **CLE charter** (`docs/CLE_CHARTER.md`) and **curriculum-decisions log** (`docs/curriculum-decisions/`).

---

## 2. Oak's ontology (languages subject)

Two parallel hierarchies, bridged by `Scheme`:

- **Mandated-knowledge taxonomy (SKOS):** `Discipline → Strand → SubStrand → ContentDescriptor → SubContentDescriptor`.
- **Teaching hierarchy:** `Subject → Scheme → Programme → UnitVariant → Lesson`, with `Unit` 1-to-many `UnitVariant`.
- **Bridge:** `Scheme hasProgression Progression`; a `Progression includesContentDescriptor` — tying mandated knowledge to a key stage.

Distinctive features: **`Thread`** (un-ordered cross-cutting theme, e.g. "the past tense", spanning non-adjacent units); reified ordering via **`Inclusion` + `sequencePosition`** (SHACL-checked contiguous); **`UnitVariantChoice`** (author "choose-one-of" at a position); **`PriorKnowledgeRequirement`** and a **required `whyThisWhyNow`** on each Unit; `Keyword` (schema.org `DefinedTerm`, doubling as phonics); and a `slug` annotation separated from the numeric `id`.

---

## 3. Structural comparison

| Concern | This project | Oak |
|---|---|---|
| Content hierarchy | CoursePhase→CourseSection→Lesson→Exercise→LanguageItem | Subject→Scheme→Programme→UnitVariant→Lesson |
| Concept/skill model | `Skill` graph **with prerequisites** (dependency / *vertical*) | `Thread` (un-ordered theme / *horizontal*); prerequisites live in the separate `Progression`/`PriorKnowledgeRequirement` layer |
| Standards alignment | CEFR baked into `cefrBand`; `CanDoStatement` (section-grain, live) | First-class SKOS knowledge taxonomy bridged via `Scheme`/`Progression` |
| Ordering | `CourseSection.ordering` exists **but is unread**; runtime sequencer + array order | Reified `sequencePosition`, SHACL-checked contiguous |
| Variants | `scenarioVariantOrder` — **mastery-gated, auto-selected** | `UnitVariant` + `UnitVariantChoice` — **author choose-one-of** |
| Prior knowledge | `prerequisiteTags` (free-text, no registry) + optional `unitIntro` prose | `PriorKnowledgeRequirement` (first-class) + required `whyThisWhyNow` |
| Learner state | Rich (sessions, FSRS, mastery, adaptive sequencing, ADR-015 composed reviews) | **None** |
| Validation | Bespoke TS validators (~61 + arch rules) | SHACL shapes |
| Identity | Single content-addressable ID (no public slug) | `slug` (public) separated from numeric `id` |
| Scope | One target language (nl), one self-directed learner, CEFR | French/German/Spanish, teacher-facing, KS2–4, exam boards |

**False equivalence to avoid:** our `Skill` prerequisite graph is *not* the analogue of Oak's `Thread`. Threads are un-ordered themes; our prerequisite graph corresponds to Oak's `Progression`/`ContentDescriptor`/`PriorKnowledgeRequirement` layer — which is arguably *more* rigorous (SHACL-validated ordering), whereas `Skill.prerequisites` (`lib/types.ts:71`) is referential-integrity-checked but has **no cycle/ordering check**.

**Also keep straight:** CEFR (a *proficiency* framework — A1/A2/B1) and the English National Curriculum (a *content* standard) are different kinds of thing; they are not interchangeable "standards."

---

## 4. The six candidate ideas, after adversarial review

A three-lens adversarial review (language-pedagogy, education-graph-data, EdTech-engineering) plus a critic re-graded an initial set of recommendations. Verdicts (the actionable proposals are carried into decision record 0002):

| # | Idea | Verdict | Note |
|---|---|---|---|
| A | Wire the dead `CourseSection.ordering` into the sequencer | **Sound — do first** | `.ordering` has **zero reads** repo-wide; `pickNextLesson` selects by array index. Real latent bug. ~2-line fix. **Supersedes** the original "add a new `sequencePosition` field," which would have created a second source of truth. |
| B | Type `prerequisiteTags` as resolvable skill IDs + validator rule | **Sound** | Closes the explicit TODO at `scripts/validate-lessons.ts:680`. *Replaces* the original "make a `whyThisWhyNow` rationale required," which would hard-fail CI on every un-backfilled lesson. |
| 1 | Finer-grained `CanDoStatement` coverage (lesson/skill, not just section) | **Overstated → rescope** | Coverage tracing already exists and runs (`updateCanDoMastery`, `lib/logic.ts:204`). Remaining work is granularity, and it is **high-stakes (CEFR mapping)** per `CLE_CHARTER.md` §4. |
| 2 | Cross-cutting `threads` tag | **Sound, low priority** | Genuinely distinct from the (vertical) Skill graph; a curriculum-authoring choice, not an engineering need. |
| C | Separate public `slug` from internal IDs | **Sound** | No `slug` field on content today; ID churn is documented (`docs/content-id-migration.md`). |
| 5 | Borrow Oak `UnitVariantChoice` (learner choose-one-of pathways) | **Product decision** | Presupposes a self-directed-pathway feature that doesn't exist; current variants are adaptive/auto-selected. |

Rejected during review: a brand-new ordering field (net-negative vs fixing the dead one); mandatory prose rationale (CI-breaking, school-framing); "build coverage tracing from scratch" (it already exists); and the framing claim that our Skill graph is "richer than Oak's threads" (a category error). The original payoff/effort ranking was also corrected: **A ≈ C (small) < 1 ≈ B (medium) < 5 ≈ rejected-#4 (large)**.

---

## 5. What *not* to copy from Oak

The RDF/OWL/SHACL machinery, exam-board/key-stage/tier modelling, and the static teacher-authoring frame — all serve Oak's "publish a national curriculum for teachers" mission. This project's bespoke TS validators already provide SHACL-equivalent constraint checking without a triple-store. The takeaways are all about strengthening the **authoring / knowledge-alignment layer**, which is the half Oak has invested in most and where this project is comparatively thin.
