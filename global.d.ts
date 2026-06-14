// Type-safe next-intl message keys: derives the key/argument types from the
// en-GB catalog so `useTranslations`/`getTranslations` autocomplete keys and
// fail compilation on typos or missing ICU arguments.

import type { messages } from "@/messages/en-GB";

declare module "next-intl" {
  interface AppConfig {
    Messages: typeof messages;
  }
}
