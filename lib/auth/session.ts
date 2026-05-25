// server-only — never import in client components.
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";

/** Returns the authenticated user's ID from the cookie-based session, or null. */
export async function getCurrentUserId(): Promise<string | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Server-component helper: returns the current user ID or redirects to /sign-in.
 * Use in RSC pages/layouts that require authentication instead of repeating the
 * getCurrentUserId + redirect pattern everywhere.
 */
export async function requireAuth(): Promise<string> {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/sign-in");
  return userId;
}
