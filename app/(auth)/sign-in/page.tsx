"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { signInWithEmail, type AuthFormState } from "@/app/(auth)/actions";
import { DEFAULT_BRAND } from "@/lib/config/brand";

const initialState: AuthFormState = {};

export default function SignInPage() {
  const [state, formAction, pending] = useActionState(signInWithEmail, initialState);
  const t = useTranslations("auth.signIn");

  return (
    <div className="auth-card">
      <h1>{DEFAULT_BRAND.productName}</h1>
      <p>{t("heading")}</p>

      {state.sent ? (
        <div className="auth-notice success">
          {t("emailSent")}
        </div>
      ) : (
        <form action={formAction}>
          {state.error && (
            <div className="auth-notice error">{state.error}</div>
          )}
          <div className="field">
            <label htmlFor="email">{t("emailLabel")}</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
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
        {t("noAccount")}{" "}
        <Link href="/sign-up">{t("createAccountLink")}</Link>
      </div>
    </div>
  );
}
