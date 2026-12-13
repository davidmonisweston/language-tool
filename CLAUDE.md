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

Where the check goes depends on the bug:
- Wrong lesson content (answer key, prompt, text): add a row to `lib/content-regressions.test.ts`, pinning the corrected value and the wrong value it replaced.
- Content mistakes that could recur anywhere (register, article, English instructions): a rule over all lessons in `lib/logic.test.ts` or `scripts/validate-lessons.ts`.
- AI grading behaviour: a live case in `tests/grader/grader.test.ts`, run against the real model (skipped without an API key). Run it a few times before relying on it.
- Prompt wording: an assertion on the prompt text in `prompts/conversation-prompts.test.ts`.

This keeps the safety net growing with the codebase.

## Lesson content rules

See `memory/lesson-content-quality-rules.md` (in the user's auto-memory) for the rules enforced by `scripts/validate-lessons.ts`. When adding lessons, follow those rules — the validator will reject violations at commit time.

## User-facing strings (i18n)

UI copy goes through **next-intl** (see ADR-014). The interface locale is resolved from the `locale` cookie in `lib/i18n/request.ts`, defaulting to `en-GB`. This is the **UI-chrome** locale — distinct from `lib/languages.ts` (ADR-010), which is the learner's **target** language (nl-NL TTS/pronunciation). Don't conflate them.

How to add/migrate strings:
- Catalog lives in `messages/en-GB/<namespace>.ts` (one file per surface), merged by `messages/en-GB/index.ts`. Add keys to the namespace that owns the surface; keep them nested by sub-area.
- Read them with `getTranslations("<ns>")` in server components and `useTranslations("<ns>")` in client components. Keys are type-checked (autocomplete + compile error on typos) via the `AppConfig` augmentation in `global.d.ts`.
- Use **ICU** for anything dynamic: plurals `{count, plural, one{# item} other{# items}}`, and number interpolation `{n, number}` (a bare `{n}` is typed as `string` and won't accept a number). Don't assemble plurals/word-order in JSX.
- Decorative glyphs (→ ✓ 🔊), CSS values, codes (A1/GBP), and dynamic data stay in JSX — they are not translatable copy.

Enforcement is an **AST lint** (`i18next/no-literal-string` in `eslint.config.mjs`, scoped to `app/**`+`components/**` `.tsx`), at **error** level in `npm run check`. Hardcoded JSX text, inline `{…}` string/ternary literals, and a hardcoded `placeholder`/`aria-label`/`alt`/`title` all fail CI. Route **all** of a file's user-facing strings through next-intl, not just some. The only legitimate escape hatch is target-language **learning content** rendered in a component (e.g. Dutch email-header labels), via a scoped `eslint-disable i18next/no-literal-string` with a reason.

What the lint does **not** catch (so don't rely on it there): a string hoisted to a variable/object before rendering (`const x = "…"; {x}`), and any non-JSX site — thrown/`toast`/`setError` strings and **server-action / API error strings** (those are still hardcoded English and not yet internationalised). Put user-facing copy directly through `t()` at the JSX site, not via an intermediate variable.

en-GB is currently the only catalog. Adding a real second UI locale is a content task: add a sibling `messages/<locale>/` directory and switch `request.ts` to import by locale — no component changes.

## What `npm run check` runs

1. `tsc --noEmit` — type errors
2. `eslint .` — lint errors (incl. the i18n no-hardcoded-strings rule)
3. `tsx scripts/validate-lessons.ts` — lesson content rules
4. `depcruise` (arch-check) — dependency-boundary rules
5. `tsx scripts/check-architecture.ts` (struct-check) — structural ADR invariants
6. `vitest run` — unit tests
