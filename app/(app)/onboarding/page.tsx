import { getBrand } from "@/lib/config/brand.server";
import { getRequestContext } from "@/app/_lib/withRequestContext";
import { OnboardingForm } from "./OnboardingForm";

export default async function OnboardingPage() {
  const ctx = await getRequestContext();
  const brand = await getBrand({ organisationId: ctx.organisationId });

  return <OnboardingForm productName={brand.productName} />;
}
