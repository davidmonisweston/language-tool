import { notFound } from "next/navigation";
import Link from "next/link";
import { getCohortLanding } from "@/lib/partners";
import { DEFAULT_BRAND } from "@/lib/config/brand";
import { getTranslations } from "next-intl/server";

export default async function CohortLandingPage({
  params,
}: {
  params: Promise<{ cohortSlug: string }>;
}) {
  const { cohortSlug } = await params;
  const brand = await getCohortLanding(cohortSlug);
  if (!brand) notFound();

  const t = await getTranslations("landing");
  const accent = brand.primaryColor ?? "#3b82f6";
  const product = DEFAULT_BRAND.productName;
  const welcomeHeading = brand.welcomeText ?? t("welcomeDefault.cohort", { name: brand.cohortName ?? brand.orgName });

  return (
    <main style={{ fontFamily: "system-ui,sans-serif", background: "#f4f4f5", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <div style={{ maxWidth: 520, width: "100%", background: "#fff", borderRadius: 12, padding: "48px 40px", border: "1px solid #e4e4e7" }}>
        {brand.logoUrl && (
          <img src={brand.logoUrl} alt={brand.orgName} style={{ height: 40, marginBottom: 24, objectFit: "contain" }} />
        )}
        <p style={{ margin: "0 0 8px", fontSize: "0.8rem", fontWeight: 600, color: accent, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          {t("orgProductLabel", { orgName: brand.orgName, productName: product })}
        </p>
        <h1 style={{ margin: "0 0 16px", fontSize: "1.6rem", fontWeight: 700, color: "#18181b", lineHeight: 1.25 }}>
          {welcomeHeading}
        </h1>
        <p style={{ margin: "0 0 24px", color: "#3f3f46", lineHeight: 1.65 }}>
          {t("body", { orgName: brand.orgName })}
        </p>
        <ul style={{ margin: "0 0 32px", paddingLeft: 20, color: "#3f3f46", lineHeight: 2 }}>
          <li>{t("features.writingFeedback")}</li>
          <li>{t("features.pronunciation")}</li>
          <li>{t("features.vocabulary")}</li>
          <li>{t("features.conversation")}</li>
        </ul>
        <Link
          href="/sign-up"
          style={{ display: "block", textAlign: "center", background: accent, color: "#fff", padding: "12px 24px", borderRadius: 8, textDecoration: "none", fontWeight: 600, fontSize: "1rem" }}
        >
          {t("cta")}
        </Link>
        <p style={{ margin: "16px 0 0", fontSize: "0.8rem", color: "#71717a", textAlign: "center" }}>
          {t("alreadyHaveAccount")}{" "}
          <Link href="/sign-in" style={{ color: accent }}>{t("signIn")}</Link>
        </p>
      </div>
    </main>
  );
}
