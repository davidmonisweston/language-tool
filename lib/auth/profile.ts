// server-only — never import in client components or lib/logic.ts
import { serviceClient } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

type ProfilePatch = Partial<
  Pick<Profile, "display_name" | "timezone" | "ui_locale" | "native_language_code">
>;

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await serviceClient()
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error || !data) return null;
  return data as Profile;
}

export async function updateProfile(
  userId: string,
  patch: ProfilePatch
): Promise<Profile | null> {
  const { data, error } = await serviceClient()
    .from("profiles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select()
    .single();

  if (error || !data) return null;
  return data as Profile;
}
