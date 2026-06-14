// Merged en-GB message catalog for next-intl.
//
// Each top-level key is a next-intl namespace, defined in its own file so that
// per-surface migrations edit disjoint files. Adding a second UI locale later
// means adding a sibling messages/<locale>/ directory with the same shape and
// switching lib/i18n/request.ts to import by locale — no component changes.

import { auth } from "./auth";
import { onboarding } from "./onboarding";
import { nav } from "./nav";
import { dashboard } from "./dashboard";
import { common } from "./common";
import { progress } from "./progress";
import { reviews } from "./reviews";
import { placement } from "./placement";
import { settings } from "./settings";
import { lesson } from "./lesson";
import { conversation } from "./conversation";
import { errors } from "./errors";
import { chunkReview } from "./chunkReview";
import { repair } from "./repair";
import { practiceRoom } from "./practiceRoom";
import { admin } from "./admin";
import { item } from "./item";
import { landing } from "./landing";

export const messages = {
  auth,
  onboarding,
  nav,
  dashboard,
  common,
  progress,
  reviews,
  placement,
  settings,
  lesson,
  conversation,
  errors,
  chunkReview,
  repair,
  practiceRoom,
  admin,
  item,
  landing,
} as const;

export type Messages = typeof messages;
