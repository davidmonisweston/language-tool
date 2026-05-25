"use server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { redirect } from "next/navigation";

export type AuthFormState = { error?: string; sent?: boolean };

function siteUrl() {
  // i18n: set NEXT_PUBLIC_SITE_URL in .env.local
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001";
}

export async function signInWithEmail(
  _: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = (formData.get("email") as string | null)?.trim();
  if (!email) return { error: "Please enter your email address." }; // i18n:

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${siteUrl()}/callback` },
  });

  if (error) {
    console.error("signInWithEmail OTP error:", error.message, error.status);
    return { error: "Could not send the link. Please try again." }; // i18n:
  }
  return { sent: true };
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
