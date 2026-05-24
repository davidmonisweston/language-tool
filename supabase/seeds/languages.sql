-- Seed: reference language data.
-- Idempotent: safe to run on any environment.

insert into languages (id, name, default_locale, cefr_supported, is_active)
values ('nl', 'Dutch', 'nl-NL', true, true)
on conflict (id) do nothing;

insert into language_locales (
  language_id, locale, label,
  default_tts_voice_male, default_tts_voice_female,
  azure_pronunciation_locale, is_default
)
values (
  'nl', 'nl-NL', 'Dutch (Netherlands)',
  'nl-NL-MaartenNeural', 'nl-NL-FennaNeural',
  'nl-NL', true
)
on conflict (language_id, locale) do nothing;
