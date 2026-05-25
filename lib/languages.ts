// server-only — canonical accessors for language and locale config.
// All language-specific constants (TTS voice IDs, Azure locale strings, etc.)
// must be read through this module, not hardcoded at call sites.
import { serviceClient } from "@/lib/supabase";

// DEFAULT_LANGUAGE_ID is owned by lib/types.ts (client-safe). Re-exporting
// here so server-side callers that already import from lib/languages keep
// a single import path; new client code should import from lib/types.
export { DEFAULT_LANGUAGE_ID } from "@/lib/types";

type LanguageRow = {
  id: string;
  name: string;
  default_locale: string;
  cefr_supported: boolean;
  is_active: boolean;
};

type LocaleRow = {
  id: string;
  language_id: string;
  locale: string;
  label: string;
  default_tts_voice_male: string | null;
  default_tts_voice_female: string | null;
  azure_pronunciation_locale: string | null;
  is_default: boolean;
};

// Module-level cache — populated on first call, stable for the server process lifetime.
let _languages: LanguageRow[] | null = null;
let _locales: LocaleRow[] | null = null;

async function loadCache(): Promise<void> {
  if (_languages !== null) return;
  const [langsRes, localesRes] = await Promise.all([
    serviceClient().from("languages").select("*"),
    serviceClient().from("language_locales").select("*"),
  ]);
  _languages = langsRes.data ?? [];
  _locales = localesRes.data ?? [];
}

export async function getLanguage(id: string): Promise<LanguageRow | null> {
  await loadCache();
  return _languages!.find((l) => l.id === id) ?? null;
}

export async function getDefaultLocale(languageId: string): Promise<string> {
  await loadCache();
  const row = _locales!.find((l) => l.language_id === languageId && l.is_default);
  return row?.locale ?? "nl-NL";
}

export async function getTtsVoice(
  languageId: string,
  gender: "male" | "female"
): Promise<string> {
  await loadCache();
  const row = _locales!.find((l) => l.language_id === languageId && l.is_default);
  const voice =
    gender === "male" ? row?.default_tts_voice_male : row?.default_tts_voice_female;
  return voice ?? (gender === "female" ? "nl-NL-FennaNeural" : "nl-NL-MaartenNeural");
}

export async function getAzurePronunciationLocale(languageId: string): Promise<string> {
  await loadCache();
  const row = _locales!.find((l) => l.language_id === languageId && l.is_default);
  return row?.azure_pronunciation_locale ?? row?.locale ?? "nl-NL";
}
