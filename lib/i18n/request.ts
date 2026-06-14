// next-intl request configuration (no URL routing).
//
// The active UI locale is resolved from the `locale` cookie — set by the
// settings interface-language action (app/(app)/settings/actions.ts) — falling
// back to en-GB for any missing or unsupported value. en-GB is currently the
// only authored catalog; when a second locale ships, switch `messages` to a
// per-locale dynamic import keyed by `locale`.

import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { messages } from "@/messages/en-GB";
import { DEFAULT_LOCALE, isSupportedLocale, type UiLocale } from "@/lib/i18n/locales";

export default getRequestConfig(async () => {
  const cookieLocale = (await cookies()).get("locale")?.value;
  const locale: UiLocale = isSupportedLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;

  return { locale, messages };
});
