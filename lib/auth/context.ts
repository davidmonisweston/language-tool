// server-only
import { serviceClient } from "@/lib/supabase";

export type CohortContext = {
  organisationId: string | null;
  cohortId: string | null;
};

export async function getActiveCohortContext(userId: string): Promise<CohortContext> {
  const { data, error } = await serviceClient()
    .from("cohort_enrolments")
    .select("cohort_id, cohorts(organisation_id)")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("enrolled_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return { organisationId: null, cohortId: null };

  const cohortRaw = data.cohorts as unknown;
  const cohort = (Array.isArray(cohortRaw) ? cohortRaw[0] : cohortRaw) as { organisation_id: string } | null;
  return {
    organisationId: cohort?.organisation_id ?? null,
    cohortId: data.cohort_id,
  };
}
