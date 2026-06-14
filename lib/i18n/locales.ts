// Supported UI locales — the single source of truth, safe to import from both
// server and client (no next/headers or server-only deps here). Adding a real
// second UI locale means adding its tag here AND a messages/<locale>/ catalog.

export const SUPPORTED_LOCALES = ["en-GB"] as const;
export const DEFAULT_LOCALE = "en-GB";

export type UiLocale = (typeof SUPPORTED_LOCALES)[number];

export function isSupportedLocale(value: string | undefined | null): value is UiLocale {
  return value != null && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}
