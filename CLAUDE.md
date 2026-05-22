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
