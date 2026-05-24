// Server-only brand resolution. Fetches org overrides from organisation_configs.
// Client components: import DEFAULT_BRAND from lib/config/brand.ts instead.

import { serviceClient } from "@/lib/supabase";
import { type BrandConfig, DEFAULT_BRAND } from "./brand";

export { DEFAULT_BRAND } from "./brand";
export type { BrandConfig } from "./brand";

export async function getBrand(ctx?: {
  organisationId?: string | null;
}): Promise<BrandConfig> {
  if (!ctx?.organisationId) return DEFAULT_BRAND;

  const { data } = await serviceClient()
    .from("organisation_configs")
    .select("display_name, logo_url, primary_color, custom_welcome_text")
    .eq("organisation_id", ctx.organisationId)
    .maybeSingle();

  if (!data) return DEFAULT_BRAND;

  return {
    ...DEFAULT_BRAND,
    productName: data.display_name ?? DEFAULT_BRAND.productName,
    logoUrl: data.logo_url ?? undefined,
    primaryColor: data.primary_color ?? undefined,
    welcomeMessage: data.custom_welcome_text ?? undefined,
  };
}
