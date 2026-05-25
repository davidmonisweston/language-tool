// Brand configuration type and default. Safe to import in client components.
// Server-side resolution (DB lookup) lives in lib/config/brand.server.ts.

export type BrandConfig = {
  productName: string;
  logoUrl?: string;
  primaryColor?: string;
  supportEmail: string;
  welcomeMessage?: string;
};

export const DEFAULT_BRAND: BrandConfig = {
  productName: "Dutch Practice Lab",
  supportEmail: "support@informededucation.com",
};
