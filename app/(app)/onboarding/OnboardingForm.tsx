"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { recordConsents } from "./actions";

const initialState = undefined;

export function OnboardingForm({ productName }: { productName: string }) {
  const [state, formAction, pending] = useActionState(recordConsents, initialState);
  const t = useTranslations("onboarding");

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "2rem 1rem" }}>
      <h1 style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>{t("welcome", { productName })}</h1>
      <p style={{ color: "#666", marginBottom: "1.5rem" }}>
        {t("subheading")}
      </p>

      <form action={formAction}>
        {state?.error && (
          <div style={{ background: "#fff0f0", border: "1px solid #ffcccc", borderRadius: 6, padding: "0.75rem 1rem", marginBottom: "1rem", color: "#c00" }}>
            {state.error}
          </div>
        )}

        <fieldset style={{ border: "none", padding: 0, margin: "0 0 1.5rem" }}>
          <legend style={{ fontWeight: 600, marginBottom: "0.75rem" }}>{t("requiredSection")}</legend>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="terms" required />
            <span>
              {t("termsLabel")}{" "}
              <a href="/legal/terms-of-use" target="_blank" rel="noopener noreferrer">
                {t("termsLink")}
              </a>
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="privacy" required />
            <span>
              {t("privacyLabel")}{" "}
              <a href="/legal/privacy-policy" target="_blank" rel="noopener noreferrer">
                {t("privacyLink")}
              </a>
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="ai_processing" required />
            <span>
              {t("aiProcessingLabel")}{" "}
              <a href="/legal/ai-feedback-disclaimer" target="_blank" rel="noopener noreferrer">
                {t("aiProcessingLink")}
              </a>
            </span>
          </label>
        </fieldset>

        <fieldset style={{ border: "none", padding: 0, margin: "0 0 1.5rem" }}>
          <legend style={{ fontWeight: 600, marginBottom: "0.75rem" }}>{t("optionalSection")}</legend>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="speech_processing" />
            <span>
              {t("speechProcessingLabel")}
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="research" />
            <span>
              {t("researchLabel")}
            </span>
          </label>

          <label style={{ display: "flex", gap: "0.75rem", cursor: "pointer" }}>
            <input type="checkbox" name="marketing" />
            <span>{t("marketingLabel")}</span>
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
          {pending ? t("submitPending") : t("submitIdle", { productName })}
        </button>
      </form>
    </div>
  );
}
