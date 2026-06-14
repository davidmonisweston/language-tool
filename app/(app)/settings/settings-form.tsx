"use client";

import { useActionState } from "react";
import {
  updateProfileAction,
  requestDeletionAction,
  type SettingsFormState,
  type DeletionFormState,
} from "./actions";
import type { Profile } from "@/lib/types";
import { useTranslations } from "next-intl";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const TIMEZONES = [
  "Europe/London",
  "Europe/Amsterdam",
  "Europe/Berlin",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
];

export function ProfileForm({ profile }: { profile: Profile }) {
  const t = useTranslations("settings");
  const initialState: SettingsFormState = {};
  const [state, formAction, pending] = useActionState(updateProfileAction, initialState);

  // Only offer locales that actually have a catalog (no false promises). Grows
  // automatically as locales are added to SUPPORTED_LOCALES + messages/<locale>/.
  const LOCALE_LABELS: Record<string, string> = { "en-GB": t("localeEnGb") };
  const LOCALES = SUPPORTED_LOCALES.map((value) => ({ value, label: LOCALE_LABELS[value] ?? value }));

  return (
    <form action={formAction} className="settings-form">
      <h2>{t("profile")}</h2>

      {state.error && <div className="auth-notice error">{state.error}</div>}
      {state.success && <div className="auth-notice success">{state.success}</div>}

      <div className="field">
        <label htmlFor="display_name">{t("displayNameLabel")}</label>
        <input
          id="display_name"
          name="display_name"
          type="text"
          defaultValue={profile.display_name ?? ""}
          placeholder={t("displayNamePlaceholder")}
          maxLength={80}
        />
      </div>

      <div className="field">
        <label htmlFor="timezone">{t("timezoneLabel")}</label>
        <select id="timezone" name="timezone" defaultValue={profile.timezone}>
          {TIMEZONES.map((tz) => (
            <option key={tz} value={tz}>{tz}</option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="ui_locale">{t("interfaceLanguageLabel")}</label>
        <select id="ui_locale" name="ui_locale" defaultValue={profile.ui_locale}>
          {LOCALES.map((l) => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
      </div>

      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? t("savePending") : t("saveIdle")}
      </button>
    </form>
  );
}

export function DeletionForm({ alreadyRequested }: { alreadyRequested: boolean }) {
  const t = useTranslations("settings");
  const initialState: DeletionFormState = { requested: alreadyRequested };
  const [state, formAction, pending] = useActionState(requestDeletionAction, initialState);

  return (
    <section className="settings-danger-zone">
      <h2>{t("dataPrivacy")}</h2>
      {state.requested ? (
        <div className="auth-notice success">
          {t("deletionSuccess")}
        </div>
      ) : (
        <>
          {state.error && <div className="auth-notice error">{state.error}</div>}
          <p>{t("deletionWarning")}</p>
          <form action={formAction}>
            <button
              className="auth-btn danger"
              type="submit"
              disabled={pending}
            >
              {pending ? t("deletePending") : t("deleteIdle")}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
