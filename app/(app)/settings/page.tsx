import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getProfile } from "@/lib/auth/profile";
import { getActiveDeletionRequest } from "@/lib/auth/deletion";
import { redirect } from "next/navigation";
import { ProfileForm, DeletionForm } from "./settings-form";

export const metadata = { title: "Settings — Dutch Practice Lab" };

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  const [profile, activeDeletion] = await Promise.all([
    getProfile(user.id),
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
