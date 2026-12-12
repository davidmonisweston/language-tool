"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { signInWithEmail, type AuthFormState } from "@/app/(auth)/actions";
import { DEFAULT_BRAND } from "@/lib/config/brand";

const initialState: AuthFormState = {};

export default function EmailForm({
  mode,
  callbackFailed = false,
}: {
  mode: "signIn" | "signUp";
  callbackFailed?: boolean;
}) {
  const [state, formAction, pending] = useActionState(signInWithEmail, initialState);
  const t = useTranslations(mode === "signIn" ? "auth.signIn" : "auth.signUp");
  const errors = useTranslations("auth.errors");
  const error = state.error ?? (callbackFailed ? "callbackFailed" : undefined);

  return (
    <div className="auth-card">
      <h1>{DEFAULT_BRAND.productName}</h1>
      <p>{t("heading")}</p>

      {state.sent ? (
        <div role="status" className="auth-notice success">
          {t("emailSent")}
        </div>
      ) : (
        <form action={formAction}>
          {error && (
            <div role="alert" className="auth-notice error">{errors(error)}</div>
          )}
          <div className="field">
            <label htmlFor="email">{t("emailLabel")}</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={state.email}
              required
              placeholder={t("emailPlaceholder")}
            />
          </div>
          <button className="auth-btn" type="submit" disabled={pending}>
            {pending ? t("submitPending") : t("submitIdle")}
          </button>
        </form>
      )}

      <div className="auth-footer">
        {mode === "signIn" ? (
          <>{t("noAccount")} <Link href="/sign-up">{t("createAccountLink")}</Link></>
        ) : (
          <>{t("alreadyAccount")} <Link href="/sign-in">{t("signInLink")}</Link></>
        )}
      </div>
    </div>
  );
}
