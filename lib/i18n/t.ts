// t(key) — typed message lookup for the current UI locale.
// Works in both server and client components.
// Adding messages/nl-NL.ts and a locale resolver is the only change needed
// to support a second UI locale — no JSX files need to change.

import { messages } from "@/messages/en-GB";
import type { MessageKey } from "@/messages/en-GB";

export type { MessageKey };

export function t(key: MessageKey): string {
  return messages[key];
}
