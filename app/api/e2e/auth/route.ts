/**
 * Test-only sign-in endpoint.
 *
 * Allows Playwright auth setup to sign in via password rather than OTP.
 * Dead-ends with 404 in production because E2E_TEST_SECRET is never set there.
 */
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const E2E_SECRET = process.env.E2E_TEST_SECRET;

export async function GET(request: NextRequest) {
  if (!E2E_SECRET) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { searchParams, origin } = new URL(request.url);
  const secret = searchParams.get("secret");
  const email = searchParams.get("email");
  const password = searchParams.get("password");

  if (!secret || secret !== E2E_SECRET || !email || !password) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }

  return NextResponse.redirect(`${origin}/dashboard`);
}
