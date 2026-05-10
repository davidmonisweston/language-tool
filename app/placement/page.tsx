import { PlacementForm } from "@/components/placement-form";
import { readState } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PlacementPage() {
  const state = await readState();
  return (
    <div className="page">
      <section className="hero">
        <span className="pill">Placement</span>
        <h1 style={{ marginTop: 12 }}>Calibrate the learner model</h1>
        <p>Collect goals, Duolingo status, and 3 diagnostic tasks, then assign Intro, A1 Review, A2 Consolidation, or B1 Bridge.</p>
      </section>
      <section className="card">
        <PlacementForm tasks={state.placementTasks} />
      </section>
    </div>
  );
}
