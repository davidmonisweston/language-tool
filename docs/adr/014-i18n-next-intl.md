# ADR-014: UI internationalisation via next-intl

**Status:** Accepted
**Date:** 2026-06-14

## Context

UI copy was a half-adopted stopgap: a hand-rolled `lib/i18n/t.ts` that resolved only `en-GB` from a flat `messages/en-GB.ts`, with a regex "adoption ratchet" test. An adversarial review found four gaps: no locale resolver, plurals hand-assembled in JSX (`n === 1 ? … : …`, which breaks for CLDR languages with >2 plural forms), interpolation spliced by JSX adjacency (locale-hostile word order), and a regex enforcement that missed `{…}` expressions, attributes, and thrown/toast strings. Only 2 of ~25 string-bearing files used the system at all.

This concerns the **UI-chrome** locale (the language of buttons, labels, errors). It is distinct from ADR-010's `lib/languages.ts`, which governs the learner's **target** language (nl-NL TTS/pronunciation). The two were at risk of being conflated.

## Decision

Adopt **next-intl** (v4) as the UI i18n runtime, **without** URL-based locale routing.

- Locale is resolved from the `locale` cookie in `lib/i18n/request.ts`, defaulting to `en-GB`; the existing route structure (`app/(app)/…`) is unchanged. The plugin is wired via `createNextIntlPlugin('./lib/i18n/request.ts')` in `next.config.mjs`, and the root layout wraps children in `NextIntlClientProvider`.
- Messages live in **per-namespace** files `messages/en-GB/<namespace>.ts`, merged by `messages/en-GB/index.ts`. Keys are type-safe via the `AppConfig` augmentation in `global.d.ts` (autocomplete + compile error on typo/missing ICU arg).
- Dynamic text uses **ICU MessageFormat** — `{count, plural, …}` and `{n, number}` — so plurals and number formatting live in the catalog, not in JSX. This closes the hand-rolled-plural and JSX-splicing gaps.
- Server components call `getTranslations("<ns>")`; client components call `useTranslations("<ns>")`.

Enforcement: the regex ratchet is replaced by an **AST lint**, `i18next/no-literal-string` (`eslint-plugin-i18next`), scoped in `eslint.config.mjs` to `app/**`+`components/**` `.tsx` at **error** level. It validates JSX text and the user-facing attributes (`placeholder`/`aria-label`/`alt`/`title`); strings routed through `t()` (expressions, not JSX text) pass. Decorative glyphs, codes, CSS values, and Intl/locale tokens are excluded by content patterns. Target-language **learning content** rendered in a component (e.g. Dutch email-header labels) is the one legitimate exception, via a scoped `eslint-disable` with a reason.

`en-GB` remains the only authored catalog. A second UI locale is purely additive: a sibling `messages/<locale>/` directory plus switching `request.ts` to import by locale — no component changes.

## Consequences

- Plural/interpolation correctness and key type-safety are now structural, not conventions.
- Enforcement is AST-based and catches hardcoded JSX text, inline `{…}` string/ternary literals, and the four user-facing attributes — the cases the old regex missed. **Known boundaries** (not closed): a string first assigned to a variable/object and then rendered (`const x = "…"; {x}`) is not tracked, and non-JSX sites are not scanned at all — thrown/toast strings and **server-action / API error strings** (e.g. in `app/(app)/settings/actions.ts`, `app/(auth)/actions.ts`) are currently hardcoded English and **not yet internationalised**. Internationalising those (return codes + a client-side map) is deferred follow-up, not done here.
- One new runtime dependency (`next-intl`) and the i18n lint dependencies; the root layout becomes `async` to read the locale.
- UI locale (`messages/`, next-intl) and target language (`lib/languages.ts`, ADR-010) are documented as separate concerns in `docs/ARCHITECTURE.md`.
