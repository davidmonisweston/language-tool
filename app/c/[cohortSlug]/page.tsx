import { notFound } from "next/navigation";
import Link from "next/link";
import { getCohortLanding } from "@/lib/partners";
import { DEFAULT_BRAND } from "@/lib/config/brand";

export default async function CohortLandingPage({
  params,
}: {
  params: Promise<{ cohortSlug: string }>;
}) {
  const { cohortSlug } = await params;
  const brand = await getCohortLanding(cohortSlug);
  if (!brand) notFound();

  const accent = brand.primaryColor ?? "#3b82f6";
  const product = DEFAULT_BRAND.productName;

  return (
    <main style={{ fontFamily: "system-ui,sans-serif", background: "#f4f4f5", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <div style={{ maxWidth: 520, width: "100%", background: "#fff", borderRadius: 12, padding: "48px 40px", border: "1px solid #e4e4e7" }}>
        {brand.logoUrl && (
          <img src={brand.logoUrl} alt={brand.orgName} style={{ height: 40, marginBottom: 24, objectFit: "contain" }} />
        )}
        <p style={{ margin: "0 0 8px", fontSize: "0.8rem", fontWeight: 600, color: accent, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          {brand.orgName} × {product}
        </p>
        <h1 style={{ margin: "0 0 16px", fontSize: "1.6rem", fontWeight: 700, color: "#18181b", lineHeight: 1.25 }}>
          {brand.welcomeText ?? `Welcome to ${brand.cohortName ?? brand.orgName}`}
        </h1>
        <p style={{ margin: "0 0 24px", color: "#3f3f46", lineHeight: 1.65 }}>
          Practise Dutch with AI-powered feedback, spaced repetition, and conversation exercises — built for {brand.orgName} learners.
        </p>
        <ul style={{ margin: "0 0 32px", paddingLeft: 20, color: "#3f3f46", lineHeight: 2 }}>
          <li>Personalised AI writing feedback</li>
          <li>Pronunciation assessment</li>
          <li>Spaced repetition vocabulary</li>
          <li>Conversation practice</li>
        </ul>
        <Link
          href="/sign-up"
          style={{ display: "block", textAlign: "center", background: accent, color: "#fff", padding: "12px 24px", borderRadius: 8, textDecoration: "none", fontWeight: 600, fontSize: "1rem" }}
        >
          Get started — it&apos;s free
        </Link>
        <p style={{ margin: "16px 0 0", fontSize: "0.8rem", color: "#71717a", textAlign: "center" }}>
          Already have an account?{" "}
          <Link href="/sign-in" style={{ color: accent }}>Sign in</Link>
        </p>
      </div>
    </main>
  );
}
