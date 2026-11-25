import { createSupabaseServerClient } from "@/lib/supabase-server";
import { ensureProfile } from "@/lib/auth/profile";
import { createClient } from "@supabase/supabase-js";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// DEV-ONLY local sign-in. Bypasses the Supabase auth email rate limit (and SMTP
// entirely) by minting a one-time token via the admin API and verifying it
// server-side, so the session cookies are written in the cookie context. Unlike
// an admin-generated magic link, this avoids the PKCE/implicit mismatch that the
// /callback route can't handle. Returns 404 outside development.
//
// Usage: GET /dev-login?email=you@example.com
export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse("Not found", { status: 404 });
  }

  const { searchParams, origin } = new URL(request.url);
  const email = searchParams.get("email");
  if (!email) {
    return new NextResponse("Pass ?email=you@example.com", { status: 400 });
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    return new NextResponse("SUPABASE_SERVICE_ROLE_KEY is not set", { status: 500 });
  }

  // 1. Admin: generate a one-time token for the email. For a new email this
  //    returns verification_type "signup" (and creates the user); for an
  //    existing one, "magiclink". Either way we get a verifiable token_hash.
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties) {
    return new NextResponse(`generateLink failed: ${error?.message ?? "no properties"}`, { status: 500 });
  }

  // 2. Verify the token through the cookie-aware server client so the session
  //    cookies are set on this response.
  const supabase = await createSupabaseServerClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({
    type: data.properties.verification_type as EmailOtpType,
    token_hash: data.properties.hashed_token,
  });
  if (verifyError) {
    return new NextResponse(`verifyOtp failed: ${verifyError.message}`, { status: 500 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    await ensureProfile(user.id, user.email ?? "");
  }

  return NextResponse.redirect(`${origin}/dashboard`);
}
