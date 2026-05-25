import { createSupabaseServerClient } from "@/lib/supabase-server";
import { ensureProfile } from "@/lib/auth/profile";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Handles the magic-link redirect from Supabase Auth.
// Exchanges the one-time code for a session, then redirects into the app.
// New users (no terms consent) are sent to /onboarding first.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // Guarantee the profile row exists regardless of whether the DB
        // trigger fired. Safe to call on every login (upsert no-ops if present).
        await ensureProfile(user.id, user.email ?? "");

        const { data: consent } = await supabase
          .from("user_consents")
          .select("id")
          .eq("user_id", user.id)
          .eq("consent_type", "terms")
          .eq("granted", true)
          .maybeSingle();

        if (!consent) {
          return NextResponse.redirect(`${origin}/onboarding`);
        }
      }

      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/sign-in?error=auth_callback_failed`);
}
