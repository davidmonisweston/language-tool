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

## User-facing strings (i18n)

User-facing copy must go through `t()` from `@/lib/i18n/t`, with the string defined in `messages/en-GB.ts` — do not hardcode English in components (same principle as the no-hardcoded-Dutch/locale arch rules). The enforcement ratchet (`lib/i18n/enforce-i18n.test.ts`) makes this binding **per file**: the moment a file imports `t()`, it must contain no hardcoded user-facing JSX text or `placeholder`/`aria-label`/`alt`/`title` attributes. So when you migrate or create a file, route **all** its strings through `t()`, not just some.

Known limitations (deliberately deferred — do not assume these work):
- `t()` resolves only `en-GB`; there is no locale switcher or second catalog yet. Adding a real locale needs a resolver + `messages/<locale>.ts` + ICU-style plural/interpolation (today plurals/interpolation are assembled in JSX at the call site, which won't survive a non-English locale).
- The ratchet is a regex heuristic; it does not catch string literals inside `{…}` expressions or thrown/toast messages. Robust enforcement needs an AST lint (ts-morph / eslint-plugin-i18next).
- Most of the app still hardcodes; the catalog ships keys for unmigrated surfaces. Migrate a surface and its keys together — don't add aspirational keys ahead of use.

## What `npm run check` runs

1. `tsc --noEmit` — type errors
2. `next lint` — lint errors
3. `tsx scripts/validate-lessons.ts` — lesson content rules
4. `vitest run` — unit tests
