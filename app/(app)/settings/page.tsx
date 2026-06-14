import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getProfile } from "@/lib/auth/profile";
import { getActiveDeletionRequest } from "@/lib/auth/deletion";
import { redirect } from "next/navigation";
import { ProfileForm, DeletionForm } from "./settings-form";
import { DEFAULT_BRAND } from "@/lib/config/brand";
import { getTranslations } from "next-intl/server";

export const metadata = { title: `Settings — ${DEFAULT_BRAND.productName}` };

export default async function SettingsPage() {
  const t = await getTranslations("settings");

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
      <h1>{t("heading")}</h1>
      <ProfileForm profile={profile} />
      <hr className="settings-divider" />
      <DeletionForm alreadyRequested={activeDeletion !== null} />
    </div>
  );
}
