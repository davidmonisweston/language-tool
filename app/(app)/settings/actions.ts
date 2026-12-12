"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { updateProfile } from "@/lib/auth/profile";
import { requestDataDeletion, getActiveDeletionRequest } from "@/lib/auth/deletion";
import { revalidatePath } from "next/cache";
import { sendDeletionAlert } from "@/lib/email/send";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { checkIsAdmin } from "@/lib/admin/stats";
import { adminStartLessonAtStep } from "@/lib/logic";
import { setConsent } from "@/lib/auth/consent";

export type SettingsFormState = { error?: string; success?: string };

export async function updateProfileAction(
  _: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const display_name = (formData.get("display_name") as string | null)?.trim() || null;
  const timezone = (formData.get("timezone") as string | null)?.trim() || "Europe/London";
  const ui_locale = (formData.get("ui_locale") as string | null)?.trim() || "en-GB";

  const result = await updateProfile(user.id, { display_name, timezone, ui_locale });
  if (!result) return { error: "Could not save your changes. Please try again." };

  // Drive next-intl: persist the chosen locale to the `locale` cookie the
  // request config reads. Only set it for a supported locale so an unknown
  // value can't strand the UI on a missing catalog (it falls back to en-GB).
  if (isSupportedLocale(ui_locale)) {
    (await cookies()).set("locale", ui_locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  }

  revalidatePath("/settings");
  return { success: "Profile updated." };
}

export type DeletionFormState = { error?: string; requested?: boolean };

export async function requestDeletionAction(
  _: DeletionFormState,
  _formData: FormData
): Promise<DeletionFormState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const existing = await getActiveDeletionRequest(user.id);
  if (existing) return { requested: true };

  const ok = await requestDataDeletion(user.id);
  if (!ok) return { error: "Could not submit your request. Please try again." };

  // Fire-and-forget admin alert — must not block or throw.
  sendDeletionAlert({
    userId: user.id,
    userEmail: user.email ?? null,
    requestedAt: new Date().toISOString(),
  }).catch(() => {});

  return { requested: true };
}

export type AdminNextLessonState = { error?: string };

/**
 * Admin-only: start any lesson at any step for the logged-in admin, then route
 * straight into the player. Re-checks checkIsAdmin server-side (the UI gate is
 * not trusted). Fails closed for non-admins.
 */
export async function adminStartLessonAction(
  _: AdminNextLessonState,
  formData: FormData
): Promise<AdminNextLessonState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  if (!(await checkIsAdmin(user.id))) return { error: "Not authorised." };

  const lessonId = (formData.get("lessonId") as string | null)?.trim();
  if (!lessonId) return { error: "Choose a lesson." };
  const stepIndex = Number.parseInt((formData.get("stepIndex") as string | null) ?? "0", 10) || 0;

  let sessionId: string;
  try {
    const result = await adminStartLessonAtStep(user.id, lessonId, stepIndex);
    sessionId = result.sessionId;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not start that lesson." };
  }

  // Outside the try: redirect() throws a control-flow signal Next intercepts.
  redirect(`/lessons/${sessionId}`);
}

export type ConsentFormState = { error?: string; success?: string; granted?: boolean };

/**
 * Grant or withdraw speech-processing consent for the signed-in learner. The
 * user id comes from the session, never the form, so a learner can only change
 * their own consent. The speaking routes keep enforcing hasConsent() server-side.
 */
export async function updateSpeechConsentAction(
  _: ConsentFormState,
  formData: FormData
): Promise<ConsentFormState> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const granted = formData.get("speech_processing") === "on";
  const ok = await setConsent(user.id, "speech_processing", granted);
  if (!ok) return { error: "Could not save your choice. Please try again." };

  revalidatePath("/settings");
  return { granted, success: granted ? "Speech processing turned on." : "Speech processing turned off." };
}
