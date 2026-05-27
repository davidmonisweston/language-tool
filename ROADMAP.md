# Roadmap

> This document describes where the product is going, not what is built today. Nothing here is committed; priorities are adjusted as the product evolves.
>
> For what exists now: `docs/ARCHITECTURE.md` (code structure), `docs/PEDAGOGY.md` (learning model), `docs/adr/` (past decisions).

---

## Product vision

A hosted Dutch language tutor that takes post-Duolingo learners from passive A1/A2 recognition to strong A2 production and early B1 competence. The distinguishing bet: **productive retrieval, integrated skills, focused feedback, and cumulative spaced review** — mechanics that mainstream apps systematically under-build.

Long-term, the codebase becomes a **curriculum engine**: a system that produces, validates, sequences, and evaluates learner-facing materials whose quality is governed by automated and human pedagogical gates, not by individual author taste.

---

## Curriculum scope

### Phase 0 (complete): Placement and calibration

Learner states their goal, self-rates CEFR, and completes a short diagnostic. Output: start at Intro, A1 review, A2 consolidation, or B1 bridge.

### Phase 1 (in progress): Duolingo reinforcement map (A1/A2)

Structured lessons mapped to the Duolingo Dutch course structure:
- **Intro (9 units)**: survival phrases, basic grammar, questions, plurals
- **A1 (60 units)**: clothes, family, home, body, jobs; present/past tense; modals; separable verbs
- **A2 (54 units)**: nature, business, media, conditionals, passive voice, Dutch history, Belgium

### Phase 2 (planned): B1 extension

14 chapters aligned to *Contact! nieuw 3*:
1. Personal identity and life story
2. Work, study, and professional routines
3. Housing, neighbourhoods, and services
4. Health, wellbeing, and appointments
5. Travel, transport, and public systems
6. Education and lifelong learning
7. Media, news, and digital life
8. Social relationships and conflict
9. Opinions, preferences, and arguments
10. Society, government, and institutions
11. Money, work rights, and practical administration
12. Culture, history, and Dutch-speaking regions
13. Environment, sustainability, and public debate
14. B1 integration: role-play, writing, listening, speaking

B1 material adds: abstract nouns, formal verbs, connectors, opinion language, argumentation, register control, longer listening/reading passages, and written messages, complaints, and summaries.

---

## Lesson loop (current + target)

Every lesson follows a structured cycle:

| Step | Purpose |
|---|---|
| Prior retrieval | Recall 5–8 older items; spaced review of due items |
| Comprehensible input | Short dialogue, message, email, story, or audio |
| Noticing | Identify one grammar, phrase, collocation, or register feature |
| Guided production | Write or say something using the target forms |
| Feedback and repair | Prompt → retry → model → explain (never "wrong, try again") |
| Transfer | Same language in a new context |
| Spaced scheduling | Items queued for review based on success, failure, latency |

---

## Curriculum engine (longer-term direction)

The engine treats each lesson as a structured artifact derived from CEFR can-do descriptors, produced through a generation-and-review pipeline, and evaluated against learning gain — not engagement metrics.

**Design principles (evidence-grounded):**

1. Objectives are CEFR can-do descriptors, not topics or grammar items.
2. Tasks are the unit of use; forms are the unit of focus (meaning-primary, reactive form attention).
3. Productive retrieval is the default; recognition (MCQ) is the exception — max 40% of exercises.
4. Cumulative spaced review is structural: every item has a per-learner schedule.
5. Interleave only confusable categories, after discrimination is possible.
6. Pushed output is required in every lesson.
7. Feedback is prompt-first, specific, and tied to the learner's actual response.
8. Four strands time-budgeted: meaning-focused input, meaning-focused output, language-focused learning, fluency development.
9. Pronunciation with intelligibility-based scoring, not native-similarity.
10. Pragmatics, register, and discourse are first-class targets.
11. LLM-generated content is provisional until it passes QA gates.
12. Engagement metrics are guardrails, not targets.

**Data model additions needed for full engine:**
`CanDoDescriptor`, `GrammarConstruction`, `LexicalChunk`, `PronunciationTarget`, `PragmaticFeature`, `AssessmentRubric`, `CurriculumUnit`, `BriefSpec`, `QAState` (draft → auto_validated → expert_reviewed → published)

**Content pipeline stages (target):**
Brief → LessonPlan → DraftArtifacts → Auto-QA lint → Calibration → Adversarial review → Expert review → Publish

---

## Near-term known gaps

These are open work items without a committed timeline. See also GitHub Issues for tracked tasks.

- **Pronunciation assessment**: Azure Pronunciation Assessment integration (nl-NL intelligibility-based scoring; prosody not available). Agreed 3-milestone plan exists in memory.
- **Classroom language genre**: Dutch instructional vocabulary audit; author `classroom_language` lessons using the `instruct` step type.
- **Dutch instruction validator**: validator rule checking that instruction steps use Dutch phrasing. Design exists; not yet built.
- **Haiku sense-check**: fresh `--all` run of the Haiku sense-check to catch grader drift.
- **Deletion request email alerts**: send email via Resend when a user submits a deletion request. Deferred until transactional email is set up.
- **Content-ID migration**: migrate content identifiers to a stable scheme that survives lesson refactors.
- **Remaining TESTING_PLAN_V2 validator rules**: some pedagogical validator rules from the original plan are not yet implemented.

---

## Evaluation plan (target)

- Pre/post calibrated instrument at intake and 3-month intervals (e.g., LexTALE-equivalent, CEFR-aligned C-test).
- Delayed retention checks at 30 and 90 days on sampled descriptors.
- Primary OKR: learning gain per active hour, not streaks or XP.
- No streak-loss dark patterns. SDT-aligned design: autonomy, competence, relatedness.
- Post-MVP: independent efficacy study with pre-registered design, ITT analysis, honest attrition reporting.
