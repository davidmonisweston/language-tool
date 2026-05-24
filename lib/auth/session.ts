// server-only — never import in client components.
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
