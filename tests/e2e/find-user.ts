import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Find an auth user by email. admin.listUsers() is paginated (50 per page by
 * default), so a single call misses users once the project has more than that.
 */
export async function findUserIdByEmail(admin: SupabaseClient, email: string): Promise<string | undefined> {
  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`User lookup failed: ${error.message}`);
    const user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (user) return user.id;
    if (data.users.length < perPage) return undefined;
  }
}
