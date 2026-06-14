// next-intl request configuration (no URL routing).
//
// The active UI locale is resolved from the `locale` cookie (set by the
// settings interface-language picker), falling back to en-GB for any missing
// or unsupported value. en-GB is currently the only authored catalog; when a
// second locale ships, switch `messages` to a per-locale dynamic import keyed
// by `locale`.

import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { messages } from "@/messages/en-GB";

export const SUPPORTED_LOCALES = ["en-GB"] as const;
export const DEFAULT_LOCALE = "en-GB";

export type UiLocale = (typeof SUPPORTED_LOCALES)[number];

function isSupported(value: string | undefined): value is UiLocale {
  return value !== undefined && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export default getRequestConfig(async () => {
  const cookieLocale = (await cookies()).get("locale")?.value;
  const locale: UiLocale = isSupported(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;

  return { locale, messages };
});
