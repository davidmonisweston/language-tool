"use client";

import { useActionState } from "react";
import {
  updateProfileAction,
  requestDeletionAction,
  type SettingsFormState,
  type DeletionFormState,
} from "./actions";
import type { Profile } from "@/lib/types";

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

const LOCALES = [
  { value: "en-GB", label: "English (UK)" },
  { value: "en-US", label: "English (US)" },
  { value: "nl-NL", label: "Nederlands" },
];

export function ProfileForm({ profile }: { profile: Profile }) {
  const initialState: SettingsFormState = {};
  const [state, formAction, pending] = useActionState(updateProfileAction, initialState);

  return (
    <form action={formAction} className="settings-form">
      <h2>Profile</h2>

      {state.error && <div className="auth-notice error">{state.error}</div>}
      {state.success && <div className="auth-notice success">{state.success}</div>}

      <div className="field">
        <label htmlFor="display_name">Display name</label>
        <input
          id="display_name"
          name="display_name"
          type="text"
          defaultValue={profile.display_name ?? ""}
          placeholder="Your name"
          maxLength={80}
        />
      </div>

      <div className="field">
        <label htmlFor="timezone">Timezone</label>
        <select id="timezone" name="timezone" defaultValue={profile.timezone}>
          {TIMEZONES.map((tz) => (
            <option key={tz} value={tz}>{tz}</option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="ui_locale">Interface language</label>
        <select id="ui_locale" name="ui_locale" defaultValue={profile.ui_locale}>
          {LOCALES.map((l) => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
      </div>

      <button className="auth-btn" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}

export function DeletionForm({ alreadyRequested }: { alreadyRequested: boolean }) {
  const initialState: DeletionFormState = { requested: alreadyRequested };
  const [state, formAction, pending] = useActionState(requestDeletionAction, initialState);

  return (
    <section className="settings-danger-zone">
      <h2>Data & privacy</h2>
      {state.requested ? (
        <div className="auth-notice success">
          Your deletion request has been received. We will process it within 30 days.
        </div>
      ) : (
        <>
          {state.error && <div className="auth-notice error">{state.error}</div>}
          <p>
            Requesting deletion will permanently remove your account and all practice data.
            This cannot be undone.
          </p>
          <form action={formAction}>
            <button
              className="auth-btn danger"
              type="submit"
              disabled={pending}
            >
              {pending ? "Submitting…" : "Delete my data"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
