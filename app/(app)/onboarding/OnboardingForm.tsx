"use client";

import { useActionState } from "react";
import { recordConsents } from "./actions";

const initialState = undefined;

export function OnboardingForm({ productName }: { productName: string }) {
  const [state, formAction, pending] = useActionState(recordConsents, initialState);

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "2rem 1rem" }}>
      <h1 style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>Welcome to {productName}</h1>
      <p style={{ color: "#666", marginBottom: "1.5rem" }}>
        Before you start, please review and confirm the following:
      </p>

      <form action={formAction}>
        {state?.error && (
          <div style={{ background: "#fff0f0", border: "1px solid #ffcccc", borderRadius: 6, padding: "0.75rem 1rem", marginBottom: "1rem", color: "#c00" }}>
            {state.error}
          </div>
        )}

        <fieldset style={{ border: "none", padding: 0, margin: "0 0 1.5rem" }}>
          <legend style={{ fontWeight: 600, marginBottom: "0.75rem" }}>Required</legend>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="terms" required />
            <span>
              I agree to the{" "}
              <a href="/legal/terms-of-use" target="_blank" rel="noopener noreferrer">
                Terms of Use
              </a>
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="privacy" required />
            <span>
              I have read the{" "}
              <a href="/legal/privacy-policy" target="_blank" rel="noopener noreferrer">
                Privacy Policy
              </a>
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="ai_processing" required />
            <span>
              I consent to AI processing my written Dutch exercises to generate personalised feedback.{" "}
              <a href="/legal/ai-feedback-disclaimer" target="_blank" rel="noopener noreferrer">
                Learn more
              </a>
            </span>
          </label>
        </fieldset>

        <fieldset style={{ border: "none", padding: 0, margin: "0 0 1.5rem" }}>
          <legend style={{ fontWeight: 600, marginBottom: "0.75rem" }}>Optional</legend>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="speech_processing" />
            <span>
              I consent to pronunciation audio recordings being stored temporarily (30 days) for assessment.
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="research" />
            <span>
              I consent to my anonymised learning data being used to improve Dutch language education research.
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="marketing" />
            <span>I&apos;d like to receive occasional product updates and tips by email.</span>
          </label>
        </fieldset>

        <button
          type="submit"
          disabled={pending}
          style={{
            background: "#0062ff",
            color: "#fff",
            border: "none",
            borderRadius: 6,
            padding: "0.75rem 1.5rem",
            fontSize: "1rem",
            cursor: pending ? "not-allowed" : "pointer",
            opacity: pending ? 0.7 : 1,
          }}
        >
          {pending ? "Saving…" : `Continue to ${productName}`}
        </button>
      </form>
    </div>
  );
}
