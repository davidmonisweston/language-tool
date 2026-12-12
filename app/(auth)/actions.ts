"use server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { redirect } from "next/navigation";

export type AuthFormState = {
  email?: string;
  error?: "missingEmail" | "rateLimited" | "unavailable" | "sendFailed";
  sent?: boolean;
};

function siteUrl() {
  // i18n: set NEXT_PUBLIC_SITE_URL in .env.local
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001";
}

export async function signInWithEmail(
  _: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = (formData.get("email") as string | null)?.trim();
  if (!email) return { error: "missingEmail" };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${siteUrl()}/callback` },
  });

  if (error) {
    console.error("signInWithEmail OTP error:", error.message, error.status);
    if (error.status === 429) return { email, error: "rateLimited" };
    if (error.status === 0 || (error.status ?? 0) >= 500) {
      return { email, error: "unavailable" };
    }
    return { email, error: "sendFailed" };
  }
  return { sent: true };
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
