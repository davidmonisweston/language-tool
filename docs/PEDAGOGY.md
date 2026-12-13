# Pedagogy and Algorithms

This document describes the learning model, instructional design principles, SRS algorithm, and evidence base behind the Dutch language tutor. It is the single reference for *why* the app is built the way it is.

For *where* things are implemented, see `docs/ARCHITECTURE.md`. For content quality rules, see `scripts/validate-lessons.ts`.

---

## 1. Learning model

The app targets learners who have completed Duolingo Dutch A1/A2 and want to move from passive recognition toward productive A2 and B1 competence. The learner model stores four kinds of state:

| State type | What it tracks |
|---|---|
| Language items | Vocabulary, chunks, grammar patterns, pronunciation targets |
| Skill state | Reading, listening, speaking, writing |
| Memory state | `unseen → exposed → recalled_once → stable`; also `overdue` and `failed` |
| Error state | Verb form, word order, article/gender, spelling, register, pragmatics |

Memory state is driven by FSRS-5 (see §5). Error state is accumulated from graded attempts and drives feedback prioritisation.

---

## 2. CEFR progression and curriculum structure

**Phase 0 — Placement**: A short diagnostic (vocabulary recall, grammar, listening, free writing) assigns the learner to one of four bands: *Intro*, *A1 Review*, *A2 Consolidation*, or *B1 Bridge*.

**Phase 1 — A1/A2 reinforcement**: Lessons follow the Duolingo Dutch course structure as the A1/A2 spine. The goal is systematic recycling of known items to close productive gaps before introducing B1 load.

**Phase 2 — B1 extension**: New B1 vocabulary is always introduced alongside known A1/A2 anchor words. B1 lessons never introduce more than 5 new items. Abstract B1 words appear inside meaningful communicative contexts, not in isolation.

The sequencer (`pickNextLesson` in `lib/logic.ts`) enforces: due/failed reviews first → current band lessons → stretch preview lessons.

---

## 3. Lesson structure (the seven-stage loop)

Every lesson follows this loop, directly aligned with Nation's four-strands model and communicative task design:

1. **Retrieval warm-up** — Recall 5–8 older items. Typed or spoken production where possible.
2. **Comprehensible input** — A short dialogue, message, email, story, or audio clip at i+1 (Krashen).
3. **Noticing task** — Identify one grammar, phrase, collocation, word-order, or register feature (Schmidt's Noticing Hypothesis).
4. **Guided production** — Write or say something using the target form (Swain's Output Hypothesis).
5. **Feedback and repair** — Prompt-first: hint → retry → model → micro-explanation. Revision is required; answers are never simply revealed.
6. **Transfer task** — Use the same language in a new context. Must differ from the production prompt by at least 5 content words (enforced by `scripts/validate-lessons.ts`).
7. **Spaced scheduling** — Items are scored and FSRS-5 computes the next review date.

**Four strands balance** (Nation 2001): each lesson targets 10–50% in each of meaning-focused input, meaning-focused output, language-focused learning, and fluency development. The validator enforces this balance.

---

## 4. Feedback engine

The feedback model has three layers:

1. **Communicative feedback** — Did the learner complete the task? (`communicativeSuccess: boolean`)
2. **Linguistic feedback** — Identify the main issue: grammar, vocabulary, word order, spelling, pronunciation, register, or pragmatics. (`targetError: ErrorType`)
3. **Next action** — One of: retry, compare with model, mini-lesson, or advance. (`nextAction: NextAction`)

Default sequence: **prompt → retry → model → explain → reuse later**.

Rules:
- Never explain every error. Prioritise errors that block meaning, errors tied to the lesson target, and recurring learner errors.
- Every correction requires a retry attempt (revision-based feedback, Lyster & Ranta 1997).
- `buildFeedback` in `lib/logic.ts` assembles the feedback event; rubric grading is delegated to `lib/providers/adapters/anthropic.ts`: Claude Haiku for writing tasks, Claude Sonnet for reading-comprehension answers, which need inference from the text.

### 4.1 Follow-up questions

After every feedback screen (correct or incorrect) a free-text input lets the learner ask a follow-up question. Incorrect answers also show a quick "Explain this" button. The response is rendered with lightweight markdown: `**bold**`, `*italic*`, `~~faulty Dutch~~` (red wavy underline), `++corrected Dutch++` (green underline). The LLM is instructed to use `~~...~~` and `++...++` only around Dutch text so the colour coding is unambiguous. Answers are capped at 300 tokens to keep responses focused.

---

## 5. FSRS-5 spaced repetition algorithm

The app uses **FSRS-5** (Free Spaced Repetition Scheduler, Ye et al. 2024) to schedule vocabulary reviews. Each item tracks two numbers:

- **Stability (S)** — days until 90% recall probability. *The next interval is S days.*
- **Difficulty (D, 1–10)** — how hard it is to increase S for this item.

### 5.1 Grades

| Value | Auto-mapped from |
|---|---|
| 1 | `!communicativeSuccess` |
| 2 | `communicativeSuccess && score ≥ 0.7` |
| 3 | `communicativeSuccess && score ≥ 0.9` |
| 4 | User override only |

Auto-grade is computed by `autoGrade(communicativeSuccess, score)` in `lib/logic.ts`. The learner can override using the rating row shown after feedback.

### 5.2 Step rating modes

The rating row question and button labels adapt to the step type, defined in `STEP_RATING_CONFIGS` in `lib/types.ts`:

| Mode | Step types | Question | Button labels |
|---|---|---|---|
| `reading` | `input`, `comprehension_task` | How easily did you read and understand the passage? | Very difficult / Somewhat difficult / Fairly easily / Very easily |
| `recall` | `retrieval`, `controlled_practice` | How well did you recall {target}? | Had to check / Recalled with effort / Recalled correctly / Recalled instantly |
| `freeProduction` | `production`, `transfer` | How freely did you express yourself? | Barely managed / With effort / Fairly fluently / Very fluently |
| `general` | `noticing`, `focus_on_form` | How well did you handle this? | Had to check / With effort / Got it / Very easily |

Only `SELF_RATING_STEP_TYPES` (`retrieval`, `controlled_practice`, `production`, `transfer`) use the learner's self-rating to drive SRS. All other step types use `autoGrade` regardless of what the learner selects. This keeps SRS anchored to memory retrieval effort, not reading ease.

### 5.2 Pre-trained weights

```typescript
const FSRS_W = [
  0.4072, 1.1829, 3.1262, 15.4722, // w[0-3]: initial stability per grade 1–4
  7.2102, 0.5316,                   // w[4-5]: initial difficulty formula
  1.0651, 0.0589,                   // w[6-7]: difficulty update
  1.5330, 0.1544, 1.0039,           // w[8-10]: recall stability growth
  1.9417, 0.1100, 0.2900, 2.2700,   // w[11-14]: lapse stability
  0.2500, 0.4100,                   // w[15-16]: hard_penalty, easy_bonus
];
```

These are the FSRS-5 default parameters (Ye et al. 2024). No per-learner personalisation is applied at this scale.

### 5.3 Core formulas

**Initial stability** (first exposure):
```
initialStability(G) = FSRS_W[G - 1]
```

**Initial difficulty**:
```
initialDifficulty(G) = clamp(FSRS_W[4] - exp(FSRS_W[5] * (G - 1)) + 1, 1, 10)
```

**Retrievability** (probability of recall after t days with stability S):
```
retrievability(t, S) = 0.9^(t / S)
```
At t = S, retrievability = 0.9 exactly — the 90% retention target.

**Stability after successful recall** (grade ≥ 2):
```
inner = exp(W[8]) * (11 - D) * S^(-W[9]) * (exp(W[10] * (1 - R)) - 1)
hard_penalty = W[15] if grade == 2 else 1    // reduces growth by 75%
easy_bonus   = W[16] if grade == 4 else 1    // reduces growth by 59%
S' = max(S * (inner * hard_penalty * easy_bonus + 1), S + 0.1)
```

Note: with default weights (W[15]=0.25, W[16]=0.41), the stability growth ordering is Hard < Easy < Good. Both Hard and Easy apply a modifier < 1 that reduces growth relative to Good. This matches the py-fsrs v5 reference implementation.

**Stability after lapse** (grade 1 = Again):
```
S' = max(W[11] * D^(-W[12]) * ((S+1)^W[13] - 1) * exp(W[14] * (1-R)), 0.1)
```

**Difficulty update**:
```
delta = -W[6] * (grade - 3)
D' = clamp(D + delta + W[7] * (W[4] - D + delta), 1, 10)
```

Mean reversion pulls D toward the initialDifficulty midpoint over time.

**Next interval**:
```
nextFSRSInterval(S) = clamp(round(S), 1, 365)
```

### 5.4 Update flow

`updateReviewForItem(state, itemId, grade)` in `lib/logic.ts`:

1. **First exposure** (no existing schedule): set S = `initialStability(grade)`, D = `initialDifficulty(grade)`.
2. **Migration guard** (existing entry without FSRS fields): derive S = `max(1, intervalDays)`, D = `clamp(5 + lapsesCount * 0.5, 1, 10)`.
3. **Recall** (grade ≥ 2): compute R from days elapsed, update S via `stabilityAfterRecall`, update D via `updateDifficulty`.
4. **Lapse** (grade = 1): update S via `stabilityAfterLapse`, update D via `updateDifficulty`.

### 5.5 Review prioritisation

`pickNextLesson` returns a review lesson whenever any item has `status === "failed"` or `dueAt ≤ now`. There is no session-count gate — reviews are always prioritised over new content when due.

---

## 6. Grading pipeline

Two grading paths exist for submitted answers:

| Path | When used | Implementation |
|---|---|---|
| Deterministic | Exact/normalised string match, tap-sound-match, matching exercises | `evaluateExerciseDeterministically` in `lib/logic.ts` |
| Rubric (LLM) | Production, transfer, conversation, focus-on-form, comprehension tasks | `evaluateRubricWithAnthropic` in `lib/anthropic.ts` |

Both paths produce `{ communicativeSuccess: boolean, correctnessScore: number, targetError: ErrorType, hint: string, explanation: string }`. The `autoGrade` function maps these to an FSRS grade.

The learner can always override the auto-grade using the 4-point rating row shown after feedback.

---

## 7. Sequencer

`pickNextLesson(state, userId, requestedLessonId)` in `lib/logic.ts`:

```
1. If requestedLessonId: return that lesson (user-pinned).
2. Find due/failed reviews sorted by dueAt ascending.
3. If any review candidates exist: return the lesson covering the most-overdue items.
4. Else return the first uncompleted lesson in the current CEFR band.
5. Else return the first stretch/preview lesson.
6. Return null if no lesson is available.
```

---

## 8. Exercise step types — full reference

Every lesson is composed of exercises, each with a `stepType` that determines its purpose, grading path, and UI. The canonical ordering for a complete lesson is:

```
retrieval → input → comprehension_task → noticing → focus_on_form →
controlled_practice → production → feedback → transfer → reflection
```

`conversation` is optional and is placed before `reflection` when present. Not every lesson includes all steps; the validator enforces minimum coverage.

### 8.1 Step-type table

| Step type | Pedagogical role | Grading | Retry? | Auto-skip? |
|---|---|---|---|---|
| `retrieval` | Rapid recall of known items | Deterministic | Yes | No |
| `input` | Receptive comprehension (reading/listening) | Deterministic | Yes | No |
| `comprehension_task` | Factual question on the `input` passage | Deterministic | Yes | No |
| `noticing` | Guided form-noticing; identify a linguistic feature | Deterministic | Yes | No |
| `focus_on_form` | Explicit form manipulation (conjugation, matching, cloze) | Deterministic | Yes | No |
| `controlled_practice` | Constrained production (fill-in, cloze) | Deterministic | Yes | No |
| `production` | Semi-free writing or speaking | Deterministic or Rubric | Yes | Conditional |
| `feedback` | Read-only model-answer comparison | Minimal deterministic | No | Yes (if prior production OK) |
| `transfer` | Independent production in a new context | Deterministic or Rubric | Yes | No |
| `reflection` | Meta-cognitive self-assessment; always passes | Deterministic (length) | No | No |
| `conversation` | Multi-turn dialogue simulation | Deterministic (required words) | N/A | No |

### 8.2 Interaction modes

Each exercise has an `interactionMode` that controls the input widget:

| Mode | Used with | What the learner does |
|---|---|---|
| `read_write` (default) | All types | Types into a textarea |
| `listen_type` | `input`, `controlled_practice` | Hears audio, types what they hear; graded by transcript similarity (Levenshtein ≤ 18%) |
| `speak_response` | `production`, `transfer`, `conversation` | Speaks; audio is transcribed; optionally assessed for pronunciation via Azure |
| `tap_sound_match` | `noticing`, `focus_on_form` | Taps word-pills that match a sound or category; graded by exact set comparison |
| `matching` | `focus_on_form` | Pairs left and right items in a two-column layout; graded by exact pair match |

### 8.3 Key exercise fields

| Field | Type | Purpose |
|---|---|---|
| `stepType` | `StepType` | Determines role, grading path, and UI |
| `interactionMode` | `InteractionMode` | Controls input widget |
| `scoringMode` | `"exact" \| "variant" \| "rubric"` | Overrides default grading logic |
| `expectedOutputs` | `string[]` | Accepted correct answers; model answer shown after feedback |
| `allowedVariants` | `string[]` | Alternative phrasings accepted as correct |
| `targetItemIds` | `string[]` | Language items scheduled in FSRS when this exercise is completed |
| `hint` | `string` | Shown after incorrect attempt |
| `explanation` | `string` | Pedagogical explanation shown after feedback |
| `passageType` | `PassageType` | Display style for `input` passages (`email`, `chat`, `dialogue`, `article`, …) |
| `passageText` | `string` | Full text of the `input` passage |
| `passageMeta` | `object` | Metadata for the passage (sender/receiver for email, title for article, etc.) |
| `matchingPairs` | `{leftText, rightText}[]` | Pairs for `matching` mode |
| `tapSoundCues` | `{soundCueLabel, displayTokens, correctTokens}` | Token set for `tap_sound_match` mode |
| `conversationConfig` | `object` | Turns, scenario, suggested responses, required words — `conversation` type only |
| `pronunciationRef` | `string` | Azure TTS reference text for pronunciation scoring (`speak_response` only) |
| `transcript` | `string` | Exact text for `listen_type` exercises |
| `requiredTerms` | `string[]` | Required for all `transfer` exercises (enforced by validator). Chips displayed above the input turn green dynamically when the term appears in the learner's draft. Terms containing `...` are treated as wildcard patterns (e.g., `"eerst...maar nu"` matches any sentence containing "eerst" before "maar nu"). After submission the LLM grader confirms which terms were used correctly; `confirmedTerms` in the feedback event records this. |

### 8.4 Grading path decision

```
evaluateExercise(input, exercise):
  if tap_sound_match or matching → deterministic only
  if scoringMode === "rubric" and stepType ≠ "feedback" → try Anthropic LLM rubric
    on success → return rubric result (gradingSource: "anthropic")
    on failure → fall back to deterministic
  else → deterministic
```

Within the deterministic path:

```
evaluateExerciseDeterministically(input, exercise):
  1. matching → exact pair comparison
  2. tap_sound_match → exact token-set comparison
  3. REQUIRED_TERM_GROUPS[exercise.id] exists → evaluateRequiredTerms()
     - Exact substring match first
     - Fuzzy pass (Levenshtein ≤ 2 per word) → spelling error, not missing term
  4. listen_type → transcriptSimilarity() ratio check
  5. exercise.id ends "-feedback" → character-count heuristic
  6. scoringMode === "exact" → normalised exact match
  7. scoringMode === "variant" → variant substring inclusion
  8. default → evaluateRubricDeterministically()
     - greeting + question pattern check
     - production/transfer/reflection: word-count ≥ 6 → pass
     - token-overlap ≥ 60% → pass
     - else → fail
```

### 8.5 Feedback event

After every submission a `FeedbackEvent` is produced:

```typescript
{
  hint: string;                  // What to try next
  explanation: string;           // Why (not shown on clean success)
  retryRequested: boolean;       // true if score < 0.8 or targetError ≠ "none"
  modelAnswer: string;           // expectedOutputs[0]
  nextAction: "retry" | "advance" | "compare_model" | "mini_lesson";
  gradingSource: "anthropic" | "deterministic";
  correctionNote?: string;       // Specific correction (e.g., "Spelling: opgegroeid")
  annotatedAnswer?: {            // Word-level span annotations
    original: string;
    spans: { text, status: "ok"|"issue", suggestion? }[]
  };
  confirmedTerms?: string[];     // Subset of requiredTerms the grader confirmed as used
}
```

`nextAction` mapping: `meaning` → `mini_lesson`; `vocabulary` → `mini_lesson`; other errors with retry → `retry`; no errors → `advance`.

---

## 9. Lesson session lifecycle

### 9.1 Session state

```typescript
{
  id: string;
  userId: string;
  lessonId: string;
  currentStepIndex: number;          // Position in lesson.exerciseIds (0-indexed)
  state: "active" | "completed";
  completedStepIds: string[];        // Exercises the user has successfully advanced past
  retryCounts: Record<string, number>; // Retries per exercise ID
  isReview: boolean;                 // True when session was scheduled by pickNextLesson as a review
}
```

### 9.2 Step advancement (`computeAdvance`)

When the user clicks Continue after a successful attempt:

1. **SRS update** — for each `targetItemId` in the current exercise (if not a `feedback` or `reflection` step), call `updateReviewForItem(state, itemId, grade)` where `grade` is the user's rated grade or `autoGrade(communicativeSuccess, score)`.
2. **Auto-skip feedback** — if the next step is `feedback` and the current step is `production` with no retries, skip forward one more step.
3. **Lesson complete** — if `nextIndex >= lesson.exerciseIds.length`:
   - Mark session `completed`
   - Schedule any lesson-level items not yet in the review system (grade defaults to 3)
   - Update can-do statement mastery if all linked lessons are done
   - Run band-advancement check (`nextBandIfReady`)
4. **Move to next step** — update `currentStepIndex`.

### 9.3 Band advancement

After every lesson completion, `nextBandIfReady` checks whether every published lesson in the user's current band is done. If yes, the user advances to the next band in the sequence:

```
Intro → A1 Review → A2 Consolidation → B1 Bridge
```

The UI redirects to `/dashboard?band=[newBand]` to show the celebration message.

### 9.4 Retry flow

- `retryRequested = true` → user stays on the same step; retry count increments; input is cleared.
- `retryRequested = false` → `computeAdvance` is called; step advances.
- The **reflection** step never requests retry and always succeeds. The button label changes to "Complete lesson".
- Users can jump back to any already-reached step using the step-dot navigation; this does not undo prior attempts.

### 9.5 Conversation steps

Conversation exercises are handled by the `<ConversationPlayer>` component rather than the main lesson form. They manage their own multi-turn dialogue state and emit a final `FeedbackEvent` when the conversation ends. SRS updates for conversation exercises follow the same path as other steps when the user advances.

---

## 10. Curriculum structure

### 10.1 Hierarchy

```
CourseSection   (19 sections across 2 phases)
  └─ Lesson     (~60 lessons total; 7–10 exercises each)
       ├─ Exercise[]       (ordered; IDs in lesson.exerciseIds)
       │    └─ LanguageItem refs (targetItemIds → scheduled on exercise completion)
       ├─ LanguageItem refs (lesson.itemIds → scheduled on lesson completion)
       └─ GrammarPattern refs (lesson.grammarPatternIds → informational)
```

### 10.2 Course sections

| Phase | Bands covered | Sections |
|---|---|---|
| Phase 1 | Intro, A1 Review, A2 Consolidation, A2–B1 Bridge | 5 sections |
| Phase 2 | B1 Bridge (14 topic chapters) | 14 sections |

Phase 2 sections require `prerequisiteBand: "A2 Consolidation"` and are unlocked only after the learner completes Phase 1.

### 10.3 CEFR bands

| Band | Content | Unlock condition |
|---|---|---|
| Intro | Core A1 survival vocabulary (units 1–9) | Always available |
| A1 Review | A1 grammar consolidation (units 10–39) | Always available |
| A2 Consolidation | A2 grammar + receptive extension | Always available |
| B1 Bridge | 14 topic chapters (identity→integration) | Complete A2 Consolidation, or `user.overrideB1 = true` |

### 10.4 Stretch preview

Lessons with `stretchPreview: true` are visible to learners in the preceding band:
- A2 lessons are visible when learner is in A1 Review
- B1 Bridge lessons are visible when learner is in A2 Consolidation

`pickNextLesson` only routes to stretch lessons when no due reviews and no current-band lessons remain.

### 10.5 Lesson metadata

Each lesson optionally carries a `LessonIntro` object displayed as a collapsible card at the top of the lesson UI:

| Field | Content |
|---|---|
| `overview` | Plain-language description of what the lesson covers |
| `revises` | Prior topics being recycled |
| `practices` | Skills being developed |
| `introduces` | Brand-new grammar or vocabulary |
| `connection` | How it links to adjacent lessons |
| `preparesFor` | What it unlocks next |
| `languageNote` | Optional meta-comment on task language |
| `supportTerms` | Glossary of Dutch grammar labels used in prompts |

### 10.6 Language items

```typescript
{
  id: string;           // e.g., "item-goedemorgen"
  text: string;         // Dutch form shown to learner
  translation: string;  // English gloss
  lemma: string;        // Dictionary form
  pos: string;          // "noun" | "verb" | "chunk" | "connector" | "adjective" | …
  cefr: string;         // Item-level proficiency
  source: "duolingo" | "contact_b1" | "custom";
  tags: string[];       // Topic and grammar tags (e.g., ["greeting", "identity"])
  introducedAt: string; // Section ID of first introduction
  notes: string;        // Pedagogical notes (gender, separable verb info, confusables)
  pronunciationTags?: string[];  // Sound features for pronunciation exercises
}
```

An item's first encounter triggers `initialStability` / `initialDifficulty` in FSRS. Subsequent encounters update `stabilityAfterRecall` or `stabilityAfterLapse` depending on grade.

### 10.7 Prerequisite tags

Lessons carry `prerequisiteTags: string[]` (e.g., `["identity", "perfect-tense", "housing"]`). These are **informational only** — the sequencer does not block access based on tags. They are used in lesson overview cards to communicate learning dependencies to the learner.

### 10.8 Lesson selection decision tree (`pickNextLesson`)

```
1. requestedLessonId supplied → return that lesson (user-pinned)
2. Any item has status "failed" or dueAt ≤ now →
     return the eligible lesson covering the most-overdue items (isReview: true)
3. Uncompleted lessons exist in user's current band →
     return the first in order (isReview: false)
4. Stretch preview available (A2/B1 learners) →
     return first uncompleted stretch lesson (isReview: false)
5. Fallback → any eligible lesson (isReview: false)
6. null → no lesson available
```

Step 2 has no session-count gate — reviews are always prioritised the moment an item becomes due.

---

## 11. Evidence base

| Principle | Source |
|---|---|
| Four strands (meaning input/output, language-focused, fluency) | Nation, I.S.P. (2001). *Learning Vocabulary in Another Language*. Cambridge University Press. |
| Input at i+1 (comprehensible input hypothesis) | Krashen, S. (1985). *The Input Hypothesis*. Longman. |
| Output hypothesis (production triggers noticing) | Swain, M. (1985). Communicative competence. In Gass & Madden (Eds.), *Input in Second Language Acquisition*. |
| Noticing hypothesis (attention required for acquisition) | Schmidt, R. (1990). The role of consciousness in second language learning. *Applied Linguistics*, 11(2), 129–158. |
| Feedback and repair (prompts > recasts for acquisition) | Lyster, R., & Ranta, L. (1997). Corrective feedback and learner uptake. *Studies in Second Language Acquisition*, 19(1), 37–66. |
| Spaced repetition (forgetting curve) | Ebbinghaus, H. (1885). *Über das Gedächtnis*. |
| SM-2 / Anki scheduling (predecessor to FSRS) | Wozniak, P. (1990). SuperMemo 2 algorithm. |
| FSRS-5 algorithm and default weights | Ye, J., et al. (2024). *A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling*. Open-source: github.com/open-spaced-repetition/py-fsrs. |
| CEFR descriptors (A1→B1 progression) | Council of Europe (2001). *Common European Framework of Reference for Languages*. |
