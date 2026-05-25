// server-only — partner org/cohort data resolution and attribution writes.
import { serviceClient } from "@/lib/supabase";

export type LandingBrand = {
  orgName: string;
  cohortName?: string;
  logoUrl?: string;
  primaryColor?: string;
  welcomeText?: string;
};

export async function getCohortLanding(cohortSlug: string): Promise<LandingBrand | null> {
  const { data } = await serviceClient()
    .from("cohorts")
    .select(`
      name,
      organisations (
        name,
        organisation_configs ( display_name, logo_url, primary_color, custom_welcome_text )
      )
    `)
    .eq("slug", cohortSlug)
    .eq("status", "active")
    .maybeSingle();

  if (!data) return null;

  const org = (Array.isArray(data.organisations) ? data.organisations[0] : data.organisations) as {
    name: string;
    organisation_configs?: { display_name: string; logo_url?: string; primary_color?: string; custom_welcome_text?: string } | { display_name: string; logo_url?: string; primary_color?: string; custom_welcome_text?: string }[] | null;
  } | null;

  const cfg = org?.organisation_configs
    ? (Array.isArray(org.organisation_configs) ? org.organisation_configs[0] : org.organisation_configs)
    : null;

  return {
    orgName: cfg?.display_name ?? org?.name ?? "Dutch Practice Lab",
    cohortName: data.name,
    logoUrl: cfg?.logo_url ?? undefined,
    primaryColor: cfg?.primary_color ?? undefined,
    welcomeText: cfg?.custom_welcome_text ?? undefined,
  };
}

export async function getOrgLanding(orgSlug: string): Promise<LandingBrand | null> {
  const { data } = await serviceClient()
    .from("organisations")
    .select("name, organisation_configs ( display_name, logo_url, primary_color, custom_welcome_text )")
    .eq("slug", orgSlug)
    .eq("status", "active")
    .maybeSingle();

  if (!data) return null;

  const cfg = (Array.isArray(data.organisation_configs) ? data.organisation_configs[0] : data.organisation_configs) as {
    display_name: string; logo_url?: string; primary_color?: string; custom_welcome_text?: string;
  } | null;

  return {
    orgName: cfg?.display_name ?? data.name,
    logoUrl: cfg?.logo_url ?? undefined,
    primaryColor: cfg?.primary_color ?? undefined,
    welcomeText: cfg?.custom_welcome_text ?? undefined,
  };
}

export async function resolveReferralCode(code: string): Promise<{
  organisationId: string | null;
  cohortId: string | null;
  referralCodeId: string;
} | null> {
  const now = new Date().toISOString();
  const { data } = await serviceClient()
    .from("referral_codes")
    .select("id, organisation_id, cohort_id, expires_at, max_redemptions")
    .eq("code", code)
    .maybeSingle();

  if (!data) return null;
  if (data.expires_at && data.expires_at < now) return null;

  if (data.max_redemptions !== null) {
    const { count } = await serviceClient()
      .from("user_attributions")
      .select("*", { count: "exact", head: true })
      .eq("referral_code_id", data.id);
    if ((count ?? 0) >= data.max_redemptions) return null;
  }

  return {
    organisationId: data.organisation_id ?? null,
    cohortId: data.cohort_id ?? null,
    referralCodeId: data.id,
  };
}

export async function writeAttribution(params: {
  userId: string;
  referralCodeId?: string | null;
  organisationId?: string | null;
  cohortId?: string | null;
  landingPage?: string | null;
}) {
  const db = serviceClient();
  await db.from("user_attributions").insert({
    user_id: params.userId,
    referral_code_id: params.referralCodeId ?? null,
    organisation_id: params.organisationId ?? null,
    cohort_id: params.cohortId ?? null,
    landing_page: params.landingPage ?? null,
  });

  if (params.cohortId) {
    await db.from("cohort_enrolments").upsert(
      { cohort_id: params.cohortId, user_id: params.userId, role: "learner", status: "active", source: "invite_link" },
      { onConflict: "cohort_id,user_id" }
    );
  }
}
