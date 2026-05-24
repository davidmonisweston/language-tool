"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signInWithEmail, type AuthFormState } from "@/app/(auth)/actions";
import { DEFAULT_BRAND } from "@/lib/config/brand";

const initialState: AuthFormState = {};

export default function SignInPage() {
  const [state, formAction, pending] = useActionState(signInWithEmail, initialState);

  return (
    <div className="auth-card">
      <h1>{DEFAULT_BRAND.productName}</h1>
      <p>Sign in to continue your practice.</p> {/* i18n: */}

      {state.sent ? (
        <div className="auth-notice success">
          Check your email — we sent you a sign-in link. {/* i18n: */}
        </div>
      ) : (
        <form action={formAction}>
          {state.error && (
            <div className="auth-notice error">{state.error}</div>
          )}
          <div className="field">
            <label htmlFor="email">Email address</label> {/* i18n: */}
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
            />
          </div>
          <button className="auth-btn" type="submit" disabled={pending}>
            {pending ? "Sending…" : "Send sign-in link"} {/* i18n: */}
          </button>
        </form>
      )}

      <div className="auth-footer">
        No account yet?{" "} {/* i18n: */}
        <Link href="/sign-up">Create one</Link> {/* i18n: */}
      </div>
    </div>
  );
}
