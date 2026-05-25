import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOrCreateProfile } from "@/lib/auth/profile";
import { getActiveDeletionRequest } from "@/lib/auth/deletion";
import { redirect } from "next/navigation";
import { ProfileForm, DeletionForm } from "./settings-form";
import { DEFAULT_BRAND } from "@/lib/config/brand";

export const metadata = { title: `Settings — ${DEFAULT_BRAND.productName}` };

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  const [profile, activeDeletion] = await Promise.all([
    getOrCreateProfile(user.id, user.email ?? ""),
    getActiveDeletionRequest(user.id),
  ]);

  if (!profile) redirect("/sign-in");

  return (
    <div className="settings-page">
      <h1>Settings</h1>
      <ProfileForm profile={profile} />
      <hr className="settings-divider" />
      <DeletionForm alreadyRequested={activeDeletion !== null} />
    </div>
  );
}
