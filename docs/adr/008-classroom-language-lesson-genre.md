# ADR-008: Classroom Language Lesson Genre

**Status:** Accepted  
**Date:** 2026-05-23

## Context

Exercise prompts throughout the curriculum use Dutch instructional vocabulary ("schrijven", "vul in", "welke", "gebruik", etc.) that learners have not been explicitly taught. This creates a situation where a learner can fail an exercise not because they don't know the Dutch content, but because they don't understand the Dutch instruction.

Two distinct vocabulary layers need tracking:
1. **Content vocabulary** — the Dutch learners are acquiring (tracked via `itemIds`)
2. **Classroom/metalanguage vocabulary** — Dutch used in task instructions

Standard lessons follow a fixed pedagogical sequence (retrieval → input → comprehension_task → … → transfer). Classroom language lessons need a different structure: direct instruction of new terms, followed by exercises that practise recognising and using them. Forcing classroom language content into the standard sequence would be pedagogically wrong.

## Decision

A `lessonGenre` field (`"standard" | "classroom_language"`) is added to the `Lesson` type. It defaults to `"standard"` when absent for backwards compatibility.

**`classroom_language` genre lessons:**
- Use the `instruct` step type, which renders a mini-card carousel (2–5 cards per exercise)
- Must have at least one `instruct` exercise (enforced by validator)
- Are exempt from all standard-genre validator rules (canonical step order, productive ratio, etc.)
- Can also use `noticing`, `controlled_practice`, `tap_sound_match`, `feedback`, and `reflection` steps

**`instruct` step type:**
- Valid in **both** `standard` and `classroom_language` lessons — used wherever new vocabulary or concepts need explicit introduction before practice
- In standard lessons, `instruct` is expected at position 0 (before `retrieval`) to introduce the target vocabulary of that lesson
- Renders as a sequential card carousel — the learner clicks "Next" to advance, "Done" on the last card
- Each `InstructCard` can carry: `title`, `body` (required), `exampleText`, `pronunciationNote`, gendered audio (`ttsTextMale`/`ttsTextFemale`, `audioUrlMale`/`audioUrlFemale`), and `dialogueLines`
- Audio uses the `/api/tts` endpoint with `nl-NL-MaartenNeural` (male) and `nl-NL-FennaNeural` (female); `audioUrl*` fields support pre-recorded files
- Image and video fields are reserved for future use
- No attempt is submitted for `instruct` steps; the exercise is marked complete in `computeAdvance` when the learner clicks "Done"
- `instruct` counts as `language_focused` strand in the four-strands balance

## Consequences

### Positive
- Classroom language can be explicitly sequenced and taught
- `instruct` card format is extensible (audio, dialogue, pronunciation, future: images/video)
- Standard lessons are unchanged — backwards compatible
- Validator enforcement prevents `instruct` in wrong context

### Negative / Trade-offs
- Classroom language lessons are exempt from productive-ratio and step-order checks — content authors must self-enforce pedagogical quality for this genre
- `lessonGenre` is optional on `Lesson` to avoid breaking existing explicit `Lesson` objects; runtime defaults to `"standard"`

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| New `passageType` on existing `input` step | `instruct` is a fundamentally different interaction (card-by-card reveal, no answer submission) — forcing it into `input` would require too many special cases |
| `supportTerms` in lesson intro only | Already present but ad hoc, not systematically sequenced, no active practice |
| Single unified step order with optional steps | Would require every step-order check to handle classroom_language exceptions inline — cleaner as a separate genre |

## Enforcement

- `Lesson.lessonGenre` is typed; TypeScript catches invalid values
- `scripts/check-architecture.ts`: no additional grep checks needed (type system covers it)
- `scripts/validate-lessons.ts`: three rules enforce genre integrity:
  - `instruct_step_in_standard_lesson` — instruct only allowed in classroom_language genre
  - `classroom_language_missing_instruct_step` — classroom_language must have at least one instruct step
  - `instruct_exercise_missing_cards` — instruct exercise must have at least one InstructCard
