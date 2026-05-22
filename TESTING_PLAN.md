# Testing setup plan (handoff to Sonnet)

Goal: introduce minimal-but-enforced testing for this solo dev site. No E2E, no component tests yet — focus on the layers where bugs have actually shipped (lesson content, scoring/sequencer logic).

Work top-to-bottom. Each step is independently committable. Stop and ask the user only if you hit something ambiguous; otherwise complete all six.

---

## Step 1 — Install Vitest + tsx

```bash
npm i -D vitest @vitest/ui tsx
```

Add to `package.json` scripts (preserve existing ones):

```json
"test": "vitest run",
"test:watch": "vitest",
"validate": "tsx scripts/validate-lessons.ts",
"check": "npm run typecheck && npm run lint && npm run validate && npm run test"
```

Create `vitest.config.ts` at repo root:

```ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "scripts/**/*.test.ts"],
    globals: false,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
```

Verify: `npm run test` exits 0 with "no tests found".

---

## Step 2 — Lesson content validator

Create `scripts/validate-lessons.ts`. It imports `initialState` from `lib/data.ts` and `REQUIRED_TERM_GROUPS` from `lib/logic.ts` (you'll need to export the latter — add `export` to its declaration at `lib/logic.ts:150`).

Rules to encode (source: `memory/lesson-content-quality-rules.md`):

1. **comprehension_task prompt ≠ input prompt** — for each lesson, gather its exercises; if both `input` and `comprehension_task` step types exist, their `prompt` strings (normalized: trim, lowercase, collapse whitespace) must differ.
2. **transfer prompt ≠ production prompt** — same idea.
3. **No sentence-number references in comprehension_task** — regex `/in de (eerste|tweede|derde|vierde|vijfde|laatste) zin/i` must not match prompt or hint.
4. **No "Kijk naar" in comprehension_task hint** — case-insensitive substring check on hint field.
5. **Every `LESSONS_WITH_CONVERSATION` entry resolves to a real conversation exercise** — for each lesson ID in that array, the computed `conv-*` ID (using `CONV_ID_EXCEPTIONS` or default rule) must exist in `initialState.exercises`. Export `LESSONS_WITH_CONVERSATION`, `CONV_ID_EXCEPTIONS`, and `lessonConvId` from `lib/data.ts` to consume cleanly.
6. **Multi-word retrieval exercises are in REQUIRED_TERM_GROUPS** — for every exercise with `step === "retrieval"` and `scoringMode === "variant"` where any `expectedOutput` contains ≥ 2 whitespace-separated tokens of length ≥ 3, either:
   - the exercise ID is a key in `REQUIRED_TERM_GROUPS`, **or**
   - the `variants` array includes the expected output with key tokens in a different order (heuristic: skip this branch — just require the `REQUIRED_TERM_GROUPS` entry to keep it simple).

Output format: collect all violations into an array of `{rule, lessonId, exerciseId, detail}`. Print as a table. If any violations, `process.exit(1)`. If none, print `✓ All N lessons valid` and exit 0.

Don't fail-fast — report all violations in one run so the user can fix in a batch.

Verify: `npm run validate` exits 0 against current `lib/data.ts`. If it doesn't, report the violations to the user — do NOT silently edit `lib/data.ts` to make them pass; some may be real bugs the user wants to see.

---

## Step 3 — Unit tests for `lib/logic.ts`

Create `lib/logic.test.ts`. The challenge: `startLesson`, `getDashboard`, `advanceLesson` all call `readState`/`writeState` which hit the filesystem (or Supabase). For pure-function tests, extract or test what you can without mocking.

**Strategy:** export the pure helpers from `lib/logic.ts` so they're testable directly. Add `export` to these (currently private):
- `normalize`
- `transcriptSimilarity`
- The scoring function — find where `scoringMode === "variant"` is evaluated and where `REQUIRED_TERM_GROUPS` is consulted (around line 280). If it's inline inside a larger function, extract a `scoreVariantAttempt(exerciseId, input, expectedOutput, variants)` helper that returns `{ correct: boolean, reason?: string }` and call it from the original site.

Write these tests (each one ~5 lines):

1. **`normalize` strips punctuation and lowercases** — `normalize("Ik HEB, gekocht!") === "ik heb gekocht"`.
2. **Variant match: exact** — score "ik heb gekocht" against expected "ik heb gekocht" → correct.
3. **Variant match: punctuation/case differences** — "Ik heb gekocht." → correct.
4. **Variant match fails on inserted word without REQUIRED_TERM_GROUPS** — for some exercise ID NOT in the table, "ik heb nieuwe schoenen gekocht" vs expected "ik heb gekocht" → incorrect (documents the original bug shape).
5. **REQUIRED_TERM_GROUPS match: tokens separated** — for `lesson-a2-hebben-retrieval`, "ik heb nieuwe schoenen gekocht" → correct (regression test for this session's fix).
6. **REQUIRED_TERM_GROUPS match: missing one token** — same exercise, "ik heb schoenen" (no `gekocht`) → incorrect.

For sequencer/SRS tests: if extracting from `startLesson` is too invasive, skip for now and add a TODO comment in the test file. The validator + scoring tests are the priority.

Verify: `npm run test` reports 6 passing tests.

---

## Step 4 — Pre-commit hook

Solo dev, so skip Husky — use a plain git hook. Create `.git/hooks/pre-commit` (note: not tracked by git; also create a tracked copy at `scripts/hooks/pre-commit` and a one-time installer).

`scripts/hooks/pre-commit` (bash, works in Git Bash on Windows):

```bash
#!/usr/bin/env bash
set -e
echo "Running pre-commit checks..."
npm run check
```

`scripts/install-hooks.sh`:

```bash
#!/usr/bin/env bash
cp scripts/hooks/pre-commit .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
echo "Pre-commit hook installed."
```

Run `bash scripts/install-hooks.sh` once. Verify by making a trivial bad change (e.g. break a lesson's comprehension_task to match its input) and attempting `git commit` — it should be blocked. Revert the bad change after.

If the user is on PowerShell only and bash isn't available, fall back to a `.git/hooks/pre-commit` that calls `npm.cmd run check` directly. Ask the user if unclear.

---

## Step 5 — Deploy gate

Find the local deploy script referenced in commit `002164a` ("Pause remote deploys and add local scripts"). Likely in `scripts/` or `package.json`. Add `npm run check` as the first step; abort deploy if it exits non-zero.

If the script is a `.ps1` or `.sh`, prepend:

```powershell
npm run check
if ($LASTEXITCODE -ne 0) { Write-Error "Checks failed — deploy aborted"; exit 1 }
```

or bash equivalent. Read the existing script first; don't guess.

---

## Step 6 — CLAUDE.md propagation

Create `CLAUDE.md` at repo root (none exists currently). Content:

```markdown
# Project conventions for Claude Code

## Testing discipline

After any edit to these files, run `npm run check` before reporting the task complete:
- `lib/data.ts` (lesson content)
- `lib/logic.ts` (scoring, sequencer, SRS)
- `lib/anthropic.ts` (grader prompts)
- `lib/conversation-targets.ts`
- Anything under `app/api/`

If a bug is discovered through live testing that the existing checks didn't catch, before fixing it:
1. Add a validator rule (in `scripts/validate-lessons.ts`) OR a unit test (in `lib/logic.test.ts`) that reproduces the bug.
2. Confirm the new check fails against current code.
3. Then fix the bug and confirm the check passes.

This keeps the safety net growing with the codebase.

## Lesson content rules

See `memory/lesson-content-quality-rules.md` (in the user's auto-memory) for the rules enforced by `scripts/validate-lessons.ts`. When adding lessons, follow those rules — the validator will reject violations at commit time.

## What `npm run check` runs

1. `tsc --noEmit` — type errors
2. `next lint` — lint errors
3. `tsx scripts/validate-lessons.ts` — lesson content rules
4. `vitest run` — unit tests
```

---

## Acceptance checklist

When all six steps are done:

- [ ] `npm run check` exits 0 on a clean checkout
- [ ] Breaking a lesson (e.g. making comprehension_task match input) causes `npm run validate` to fail with a clear message
- [ ] Breaking `lib/logic.ts` scoring (e.g. removing the `lesson-a2-hebben-retrieval` entry from `REQUIRED_TERM_GROUPS`) causes `npm run test` to fail
- [ ] `git commit` is blocked when checks fail
- [ ] The deploy script refuses to run when checks fail
- [ ] `CLAUDE.md` exists at repo root with the rules above

## Notes / gotchas

- `lib/data.ts` is large; importing it in a script is fine but be aware it pulls in `lib/store.ts`. If that has side effects on import (e.g. file I/O at module top level), wrap the validator's imports inside a try or refactor `data.ts` to keep `initialState` import-pure. Check `lib/store.ts` before assuming.
- Don't add Husky, lint-staged, or Playwright. The user explicitly wants basics only.
- Don't write component tests, snapshot tests, or API integration tests in this PR. Those are future work.
- If extracting `scoreVariantAttempt` from `lib/logic.ts` requires touching more than ~30 lines, leave it inline and write the tests against the higher-level function that calls it instead — but only if you can do so without filesystem mocking. If you can't, drop tests 2–6 down to whatever subset is testable and document the gap.
