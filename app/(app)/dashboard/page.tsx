import Link from "next/link";
import { StartLessonButton } from "@/components/start-lesson-button";
import { getDashboard } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";
import { DEFAULT_FEATURES } from "@/lib/config/features";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const userId = await requireAuth();
  const [dashboard, params] = await Promise.all([getDashboard(userId), searchParams]);
  const bandAdvanced = params.band ?? null;

  const skillIcons: Record<string, string> = {
    reading: "📖",
    listening: "🎧",
    speaking: "🎤",
    writing: "✍️",
  };

  const masteryColors: Record<string, string> = {
    not_started: "muted",
    in_progress: "warn",
    secure: "success",
  };

  return (
    <div className="page">
      {bandAdvanced && (
        <div className="band-banner">
          <strong>🎉 Level up — {bandAdvanced}!</strong>
          <p style={{ fontSize: "0.9rem", marginTop: 4 }}>
            You completed all lessons in your previous band. New content is now unlocked.
          </p>
        </div>
      )}

      <section className="hero">
        <div className="row between wrap">
          <div>
            <span className="pill">{dashboard.user.currentBand}</span>
            <h1>Goedendag! 👋</h1>
            <p>Keep up your Dutch practice — consistency beats intensity.</p>
          </div>
          <StartLessonButton />
        </div>

      </section>

      {dashboard.activeSession && (
        <div className="continue-banner">
          <div className="continue-text">
            <h3>Resume where you left off</h3>
            <p>You have an active lesson in progress.</p>
          </div>
          <Link href="/lessons/current" className="button sm">
            Continue →
          </Link>
        </div>
      )}

      {!dashboard.activeSession && dashboard.dueReviews > 0 && (
        <div className="continue-banner" style={{ background: "var(--warn-light)", borderColor: "var(--warn)" }}>
          <div className="continue-text">
            <h3>🔄 {dashboard.dueReviews} item{dashboard.dueReviews !== 1 ? "s" : ""} due for review</h3>
            {dashboard.dueItemTexts && dashboard.dueItemTexts.length > 0 ? (
              <p>{dashboard.dueItemTexts.join(", ")}{dashboard.dueReviews > dashboard.dueItemTexts.length ? ` +${dashboard.dueReviews - dashboard.dueItemTexts.length} more` : ""}</p>
            ) : (
              <p>Your next session will include a spaced review of recently learned vocabulary.</p>
            )}
          </div>
          <Link href="/lessons/current" className="button sm">
            Start review →
          </Link>
        </div>
      )}

      <div className="grid cols-3">
        <div className="stat-card">
          <div className="stat-icon">📚</div>
          <div className="stat-label">Lessons done</div>
          <div className="stat-value">{dashboard.completedLessons}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">🔄</div>
          <div className="stat-label">Due reviews</div>
          <div className="stat-value" style={{ color: dashboard.dueReviews > 0 ? "var(--warn)" : "var(--success)" }}>
            {dashboard.dueReviews}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">🎯</div>
          <div className="stat-label">Focus</div>
          <div style={{ fontSize: "1rem", fontWeight: 700, marginTop: 8 }}>
            {dashboard.user.skillFocus.join(" · ")}
          </div>
        </div>
      </div>

      <div className="card stack">
        <div className="row between">
          <div>
            <h2>Practice Room</h2>
            <p className="muted small">Scenario-based chunk practice and spaced review.</p>
          </div>
          <Link href="/review" className="button secondary sm">Chunk review →</Link>
        </div>
      </div>

      {dashboard.nextExercise && (
        <div className="card stack" style={{ borderLeft: "4px solid var(--accent, #63B3ED)" }}>
          <div className="row between wrap" style={{ gap: 8 }}>
            <div className="stack" style={{ gap: 4 }}>
              <h2 style={{ margin: 0 }}>Recommended next</h2>
              <p className="muted small" style={{ margin: 0 }}>
                {dashboard.nextExercise.kind === "srs_review" && "Spaced review — reinforce what you've learned"}
                {dashboard.nextExercise.kind === "repair_drill" && "Drill a specific grammar point you're working on"}
                {dashboard.nextExercise.kind === "scenario_continue" && "Continue your current scenario"}
                {dashboard.nextExercise.kind === "transfer_task" && "Apply a skill you've mastered in a new context"}
                {dashboard.nextExercise.kind === "free_production" && "Open practice — respond naturally"}
              </p>
            </div>
            <Link href="/lessons/current" className="button sm" style={{ flexShrink: 0 }}>
              Start →
            </Link>
          </div>
        </div>
      )}

      <div className="grid cols-2">
        <div className="card stack">
          <div className="row between">
            <h2>Can-do progress</h2>
            <Link href="/progress" className="button secondary sm">Map →</Link>
          </div>
          <ul className="list">
            {dashboard.canDoStatements.map((item) => (
              <li key={item.id} className="list-item">
                <div className="row between">
                  <span style={{ fontSize: "0.9rem" }}>{item.statement}</span>
                  <span className={`pill ${masteryColors[item.masteryState] ?? "muted"}`} style={{ flexShrink: 0 }}>
                    {item.masteryState === "not_started" ? "Not started" : item.masteryState === "in_progress" ? "In progress" : "✓ Secure"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="card stack">
          <h2>Skill balance</h2>
          {Object.entries(dashboard.skillBalance).map(([skill, count]) => (
            <div key={skill} className="stack" style={{ gap: 6 }}>
              <div className="row between">
                <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                  {skillIcons[skill] ?? "•"} {skill.charAt(0).toUpperCase() + skill.slice(1)}
                </span>
                <span className="muted small">{count} lessons</span>
              </div>
              <div className="progress-bar">
                <span style={{ width: `${Math.min(100, count * 12)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {DEFAULT_FEATURES.scenarioMode && (
        <div className="card stack">
          <div className="row between">
            <div>
              <h2>Practice Room</h2>
              <p className="muted small" style={{ marginTop: 4 }}>
                Scenario-based conversations — respond naturally, get targeted feedback.
              </p>
            </div>
            <Link href="/practice-room" className="button sm" style={{ flexShrink: 0 }}>
              Open →
            </Link>
          </div>
        </div>
      )}

      {dashboard.recentAttempts.length > 0 && (
        <div className="card stack">
          <div className="row between">
            <h2>Recent attempts</h2>
            <Link href="/reviews" className="button secondary sm">Review queue →</Link>
          </div>
          <ul className="list">
            {dashboard.recentAttempts.map((attempt) => (
              <li key={attempt.id} className="list-item">
                <div className="row between">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                      {attempt.targetError === "none" ? "✓ Correct" : `Issue: ${attempt.targetError.replace(/_/g, " ")}`}
                    </div>
                    <div className="muted small" style={{ marginTop: 2 }}>{attempt.inputText}</div>
                  </div>
                  <span className={`pill ${attempt.targetError === "none" ? "success" : "danger"}`}>
                    {attempt.correctnessScore >= 0.8 ? "✓" : "✗"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
