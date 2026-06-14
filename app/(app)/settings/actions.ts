"use server";

import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { updateProfile } from "@/lib/auth/profile";
import { requestDataDeletion, getActiveDeletionRequest } from "@/lib/auth/deletion";
import { revalidatePath } from "next/cache";
import { sendDeletionAlert } from "@/lib/email/send";
import { isSupportedLocale } from "@/lib/i18n/locales";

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
