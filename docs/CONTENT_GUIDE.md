# Content Guide

How to author lessons, exercises, and vocabulary for Dutch Practice Lab.

---

## File locations

| Content type | File |
|---|---|
| Lessons | `lib/data.ts` — `lessons[]` |
| Exercises | `lib/data.ts` — `exercises[]` |
| Vocabulary items | `lib/data.ts` — `languageItems[]` |
| Conversation scenarios | `lib/data.ts` — `conversationExercises[]` |

---

## Lesson structure

```ts
{
  id: "nl-a1-word-order-main-clause-001",  // stable, never change after publishing
  version: 1,
  title: "Word order in main clauses",
  description: "...",
  cefrBand: "A1 Review",
  genre: "grammar",                 // or "vocabulary", "conversation", "classroom_language"
  languageId: "nl",
  topicCluster: "...",
  primarySkill: "writing",
  secondarySkills: ["reading"],
  unitIntro: { ... },               // optional: UnitIntroCard at lesson start
  canDo: "I can write simple main clauses with correct word order.",
}
```

### CEFR bands
`"Intro" | "A1 Review" | "A2 Consolidation" | "B1 Bridge"`

### Genres
`"grammar" | "vocabulary" | "conversation" | "classroom_language"`

---

## Exercise structure

```ts
{
  id: "nl-a1-word-order-ex-001",
  lessonId: "nl-a1-word-order-main-clause-001",
  languageId: "nl",
  version: 1,
  stepType: "write",                // "write" | "translate" | "listen" | "speak" | "instruct" | "conversation"
  prompt: "Write a sentence...",    // task instruction shown to the learner
  expectedOutputs: ["hij loopt", "hij loopt naar school"],
  rubric: "...",                    // grading rubric passed to the AI
  requiredTerms: [                  // optional: vocabulary that must appear
    { term: "hij", aliases: ["hij"] },
  ],
  compressionTask: "...",           // optional: different from prompt (for comprehension)
  transferTask: "...",              // optional: production prompt (for transfer)
}
```

---

## Content quality rules (enforced by `npm run validate`)

The full list is in `scripts/validate-lessons.ts`. Key rules:

1. **Exercise IDs must be globally unique** — never reuse or recycle IDs.
2. **Every lesson must have exactly one `conversation` exercise** — ensures learners always get a conversation step.
3. **`compressionTask` must differ from `prompt`** — comprehension should test different skill than production.
4. **`transferTask` must differ from the `expectedOutputs` topic** — transfer means applying to a *new* situation.
5. **`requiredTerms` uses `REQUIRED_TERM_GROUPS`** — multi-word terms must be grouped correctly.
6. **`rubric` length**: 30–2000 characters.
7. **`expectedOutputs`**: at least 2 variants for open-ended exercises.

---

## Vocabulary items (`languageItems`)

```ts
{
  id: "nl-vocab-lopen-001",
  languageId: "nl",
  targetText: "lopen",
  translationText: "to walk / to run",
  exampleSentence: "Hij loopt naar school.",
  cefrLevel: "A1",
  topicCluster: "movement",
}
```

Vocabulary is linked to exercises via `requiredTerms` (the term text must appear in `languageItems.targetText` or its aliases).

---

## Conversation scenarios

Conversation exercises use the `conversation` step type. The `prompt` field is the scenario description given to the AI for the opening turn.

```ts
{
  id: "nl-conv-greetings-001",
  stepType: "conversation",
  prompt: "You are meeting your Dutch neighbour for the first time...",
  rubric: "Assess: did the learner greet appropriately, ask at least one question, ...",
}
```

---

## Adding a new lesson: checklist

- [ ] Give the lesson and all exercises stable, unique IDs
- [ ] Set `version: 1` — bump on breaking content changes
- [ ] Include a `unitIntro` for new concept lessons
- [ ] Include at least one `write` or `translate` exercise
- [ ] Include exactly one `conversation` exercise
- [ ] Add matching vocabulary to `languageItems`
- [ ] Run `npm run validate` — fix any errors before committing
- [ ] Run `npm run check` — all tests must pass
