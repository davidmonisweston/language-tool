# Content ID Migration

## Target format

All content IDs should follow the format:

```
<languageId>-<band>-<topic>-<type>-<nnn>
```

Examples:
- `nl-intro-greetings-lesson-001`
- `nl-a1-housing-exercise-003`
- `nl-b1-culture-item-001`

The regex is `CONTENT_ID_REGEX` in `lib/types.ts`.

## Status

The ID rename pass (A5.2) is deferred. All existing IDs predate this format. The validator does **not** enforce the regex on existing content — it will be added as a rule once the rename pass is complete.

## Existing non-conforming IDs

All current IDs use legacy formats such as `lesson-b1-culture`, `item-goedemorgen`, `a1-10-39`, `conv-greetings-station`, etc. These will be renamed in a dedicated PR with an `idAliases` map to preserve backward compatibility with any persisted state.

The rename pass should proceed after A6 (Supabase attempts tables) lands, so that any persisted `lesson_attempts.lesson_id` values referencing old IDs are migrated in the same PR.
