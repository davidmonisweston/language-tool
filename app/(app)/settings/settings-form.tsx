"use client";

import { useActionState, useState } from "react";
import {
  updateProfileAction,
  requestDeletionAction,
  adminStartLessonAction,
  updateSpeechConsentAction,
  type SettingsFormState,
  type ConsentFormState,
  type DeletionFormState,
  type AdminNextLessonState,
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

export type AdminLessonOption = {
  id: string;
  title: string;
  cefrBand: string;
  steps: { index: number; stepType: string }[];
};

/**
 * Admin-only control: jump the current admin straight into any lesson at any
 * step, bypassing the normal sequencer/gating. The server action re-checks
 * admin status, so rendering this is a convenience, not a security boundary.
 */
export function AdminNextLessonForm({ lessons }: { lessons: AdminLessonOption[] }) {
  const t = useTranslations("settings");
  const [state, formAction, pending] = useActionState(adminStartLessonAction, {} as AdminNextLessonState);
  const [lessonId, setLessonId] = useState(lessons[0]?.id ?? "");

  if (lessons.length === 0) {
    return (
      <section className="settings-form">
        <h2>{t("adminTools")}</h2>
        <p className="muted small">{t("adminNoLessons")}</p>
      </section>
    );
  }

  const selected = lessons.find((l) => l.id === lessonId) ?? lessons[0];
  const steps = selected?.steps ?? [];

  // Group consecutive same-band lessons into <optgroup>s (lessons arrive
  // band-sorted from the server). Labels are built as variables so the i18n
  // lint doesn't flag the dynamic content as hardcoded copy.
  const groups: { band: string; items: AdminLessonOption[] }[] = [];
  for (const l of lessons) {
    const last = groups[groups.length - 1];
    if (last && last.band === l.cefrBand) last.items.push(l);
    else groups.push({ band: l.cefrBand, items: [l] });
  }
  const stepLabel = (s: { index: number; stepType: string }) => `${s.index + 1}. ${s.stepType}`;

  return (
    <form action={formAction} className="settings-form">
      <h2>{t("adminTools")}</h2>
      <p className="muted small">{t("adminNextLessonHelp")}</p>
      {state.error && <div className="auth-notice error">{state.error}</div>}

      <div className="field">
        <label htmlFor="admin_lesson">{t("adminLessonLabel")}</label>
        <select
          id="admin_lesson"
          name="lessonId"
          value={lessonId}
          onChange={(e) => setLessonId(e.target.value)}
        >
          {groups.map((g) => (
            <optgroup key={g.band} label={g.band}>
              {g.items.map((l) => (
                <option key={l.id} value={l.id}>{l.title}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="admin_step">{t("adminStepLabel")}</label>
        {/* key forces the step selector to reset to step 1 when the lesson changes */}
        <select id="admin_step" name="stepIndex" key={lessonId} defaultValue="0">
          {steps.map((s) => (
            <option key={s.index} value={s.index}>{stepLabel(s)}</option>
          ))}
        </select>
      </div>

      <button className="auth-btn" type="submit" disabled={pending || !lessonId}>
        {pending ? t("adminStartPending") : t("adminStartButton")}
      </button>
    </form>
  );
}

export function SpeechConsentForm({ granted }: { granted: boolean }) {
  const t = useTranslations("settings");
  const initialState: ConsentFormState = { granted };
  const [state, formAction, pending] = useActionState(updateSpeechConsentAction, initialState);
  const current = state.granted ?? granted;

  return (
    <form action={formAction} className="settings-form" id="speech-consent">
      <h2>{t("speechConsentHeading")}</h2>
      {state.error && <div className="auth-notice error">{state.error}</div>}
      {state.success && <div className="auth-notice success">{state.success}</div>}
      <p className="small">{t("speechConsentHelp")}</p>
      <p className="small">
        {current ? t("speechConsentStatusOn") : t("speechConsentStatusOff")}
      </p>
      <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
        <input type="checkbox" name="speech_processing" defaultChecked={current} key={String(current)} />
        <span>{t("speechConsentLabel")}</span>
      </label>
      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? t("savePending") : t("speechConsentSave")}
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
