import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getProfile } from "@/lib/auth/profile";
import { getActiveDeletionRequest } from "@/lib/auth/deletion";
import { redirect } from "next/navigation";
import { ProfileForm, SpeechConsentForm, DeletionForm, AdminNextLessonForm, type AdminLessonOption } from "./settings-form";
import { DEFAULT_BRAND } from "@/lib/config/brand";
import { checkIsAdmin } from "@/lib/admin/stats";
import { hasConsent } from "@/lib/auth/consent";
import { readState } from "@/lib/store";
import { getTranslations } from "next-intl/server";

export const metadata = { title: `Settings — ${DEFAULT_BRAND.productName}` };

// Band display order for grouping the admin lesson picker.
const BAND_RANK: Record<string, number> = {
  "Intro": 0, "A1 Review": 1, "A2 Consolidation": 2, "B1 Bridge": 3,
};

async function adminLessonOptions(): Promise<AdminLessonOption[]> {
  const state = await readState();
  const byId = new Map(state.exercises.map((e) => [e.id, e]));
  return state.lessons
    .map((l) => ({
      id: l.id,
      title: l.title,
      cefrBand: l.cefrBand,
      steps: l.exerciseIds
        .map((id) => byId.get(id))
        .filter((e): e is NonNullable<typeof e> => Boolean(e))
        .map((e, index) => ({ index, stepType: e.stepType })),
    }))
    .sort(
      (a, b) =>
        (BAND_RANK[a.cefrBand] ?? 99) - (BAND_RANK[b.cefrBand] ?? 99) ||
        a.title.localeCompare(b.title)
    );
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  const [profile, activeDeletion, isAdmin, speechConsent] = await Promise.all([
    getProfile(user.id),
    getActiveDeletionRequest(user.id),
    checkIsAdmin(user.id),
    hasConsent(user.id, "speech_processing"),
  ]);

  if (!profile) redirect("/sign-in");

  const adminLessons = isAdmin ? await adminLessonOptions() : [];

  return (
    <div className="settings-page">
      <h1>{t("heading")}</h1>
      <ProfileForm profile={profile} />
      <hr className="settings-divider" />
      <SpeechConsentForm granted={speechConsent} />
      {isAdmin && (
        <>
          <hr className="settings-divider" />
          <AdminNextLessonForm lessons={adminLessons} />
        </>
      )}
      <hr className="settings-divider" />
      <DeletionForm alreadyRequested={activeDeletion !== null} />
    </div>
  );
}
