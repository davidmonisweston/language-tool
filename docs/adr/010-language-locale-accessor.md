# ADR-010: Language and locale config via lib/languages.ts

**Status:** Accepted  
**Date:** 2026-05-24

## Context

The first version of the app hardcoded `nl-NL` as the Azure TTS locale and pronunciation locale in `lib/azure/tts.ts` and `lib/azure/pronunciation.ts`. As the product adds new languages, every call site would need to be updated manually.

## Decision

All language-specific runtime constants (TTS voice IDs, Azure pronunciation locale, default BCP-47 locale string) are read from the `languages` and `language_locales` Supabase tables via `lib/languages.ts`. The module caches the result at module load time.

`lib/languages.ts` is the **only permitted location** for the string `nl-NL` in product code. All other files must call an accessor from this module.

A `struct-check` rule (`no_hardcoded_nl_nl_locale`) enforces this: any file outside `lib/languages.ts` that contains the literal `nl-NL` fails CI.

## Consequences

- Adding a new language (e.g. `fr`) requires only: a `languages` row, a `language_locales` row, and updating call sites to pass `languageId` instead of `'nl'`.
- The module-load cache means DB reads happen once per server process, not per request.
- `assessPronunciation` and `synthesizeDutch` now accept `languageId: string` (defaulting to `'nl'`) instead of `locale: string`, shifting the abstraction level up one step.
