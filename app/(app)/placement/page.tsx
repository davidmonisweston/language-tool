import { PlacementForm } from "@/components/placement-form";
import { readState } from "@/lib/store";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

export default async function PlacementPage() {
  const [state, t] = await Promise.all([readState(), getTranslations("placement")]);
  return (
    <div className="page">
      <section className="hero">
        <span className="pill">{t("pill")}</span>
        <h1 style={{ marginTop: 12 }}>{t("heading")}</h1>
        <p>{t("subheading")}</p>
      </section>
      <section className="card">
        <PlacementForm tasks={state.placementTasks} />
      </section>
    </div>
  );
}
