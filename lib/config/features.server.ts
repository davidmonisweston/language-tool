// Server-only feature flag resolution. Merges env defaults with cohort and org overrides.
// Precedence (highest to lowest): organisation_configs → cohorts.settings → env defaults.
// Client components: import DEFAULT_FEATURES from lib/config/features.ts instead.

import { serviceClient } from "@/lib/supabase";
import { type Features, DEFAULT_FEATURES } from "./features";

type FeatureFlagOverrides = Partial<Record<keyof Features, boolean>>;

export async function resolveFeatures(ctx?: {
  organisationId?: string | null;
  cohortId?: string | null;
}): Promise<Features> {
  if (!ctx?.organisationId && !ctx?.cohortId) return { ...DEFAULT_FEATURES };

  const client = serviceClient();
  let orgFlags: FeatureFlagOverrides = {};
  let cohortFlags: FeatureFlagOverrides = {};

  if (ctx.cohortId) {
    const { data } = await client
      .from("cohorts")
      .select("settings")
      .eq("id", ctx.cohortId)
      .maybeSingle();
    const settings = data?.settings as { feature_flags?: FeatureFlagOverrides } | null;
    if (settings?.feature_flags) cohortFlags = settings.feature_flags;
  }

  if (ctx.organisationId) {
    const { data } = await client
      .from("organisation_configs")
      .select("feature_flags")
      .eq("organisation_id", ctx.organisationId)
      .maybeSingle();
    if (data?.feature_flags) orgFlags = data.feature_flags as FeatureFlagOverrides;
  }

  // Spread order: env < cohort < org (org has highest precedence)
  return { ...DEFAULT_FEATURES, ...cohortFlags, ...orgFlags };
}
