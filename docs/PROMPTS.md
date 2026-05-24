# Prompts Guide

How prompt versioning works and how to add or update prompts.

---

## Where prompts live

```
prompts/
  index.ts              — registry: maps (id, version) → prompt object
  grading/
    rubric-v1.ts        — rubric grading prompt (version 1)
    ...
  feedback/
    explain-v1.ts       — feedback explanation prompt
  conversation/
    opening-v1.ts       — conversation opener
    turn-v1.ts          — conversation turn responder
    grade-v1.ts         — conversation grading
```

---

## Prompt object shape

```ts
export const myPrompt: Prompt = {
  id: "rubric-grading",
  version: 1,
  description: "One-line description of what this prompt does",
  template: `...the system prompt text...`,
  sha256: "abcdef...",   // SHA-256 of the template string — set by snapshot test
};
```

---

## Versioning rule

**Never silently mutate a prompt.** If the template changes in a way that could change model behaviour:

1. Create a new file `prompts/<category>/<id>-v<n+1>.ts`
2. Register it in `prompts/index.ts`
3. Update the call site to request the new version
4. Run `npm run test` — the snapshot test will fail with a hash mismatch
5. Update the `sha256` field in the new prompt file

This ensures: (a) the AI system always knows which prompt version produced a given output, (b) accidental edits to prompts are caught by CI.

---

## Snapshot tests

`prompts/prompts.test.ts` computes the SHA-256 of each registered prompt template and checks it matches the stored `sha256` field. If a prompt template changes without a version bump, the test fails.

Run: `npx vitest run prompts`

---

## Adding a new prompt

1. Create `prompts/<category>/<id>-v1.ts`
2. Set `sha256: ""` initially
3. Run `npx vitest run prompts` — the test will print the expected hash
4. Set `sha256` to the printed value
5. Re-run the test — it should pass
6. Register the prompt in `prompts/index.ts`
7. Import and use it in the provider (`lib/providers/`)

---

## Prompt IDs and version constants

Provider files export constants like `RUBRIC_PROMPT_ID` and `RUBRIC_PROMPT_VERSION`. These are used by:
- The provider to fetch the correct prompt
- The `billable_usage` row to record which prompt version produced the output
- The observability layer to correlate complaints with specific model behaviour

Do not hardcode version numbers at call sites — always use the exported constants.
