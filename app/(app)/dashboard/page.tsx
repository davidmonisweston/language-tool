import Link from "next/link";
import { StartLessonButton } from "@/components/start-lesson-button";
import { getDashboard } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";
import { DEFAULT_FEATURES } from "@/lib/config/features";
import { t } from "@/lib/i18n/t";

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

  const skillNames: Record<string, string> = {
    reading: t("dashboard.skill.reading"),
    listening: t("dashboard.skill.listening"),
    speaking: t("dashboard.skill.speaking"),
    writing: t("dashboard.skill.writing"),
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
          <strong>🎉 {t("dashboard.bandBanner.levelUp")} {bandAdvanced}!</strong>
          <p style={{ fontSize: "0.9rem", marginTop: 4 }}>{t("dashboard.bandBanner.body")}</p>
        </div>
      )}

      <section className="hero">
        <div className="row between wrap">
          <div>
            <span className="pill">{dashboard.user.currentBand}</span>
            <h1>{t("dashboard.greeting")}</h1>
            <p>{t("dashboard.tagline")}</p>
          </div>
          <StartLessonButton />
        </div>

      </section>

      {dashboard.activeSession && (
        <div className="continue-banner">
          <div className="continue-text">
            <h3>{t("dashboard.continueLesson.heading")}</h3>
            {dashboard.activeLesson ? (
              <p>
                <strong>{dashboard.activeLesson.title}</strong> · {t("dashboard.continueLesson.stepLabel")} {dashboard.activeLesson.currentStep} / {dashboard.activeLesson.totalSteps}
              </p>
            ) : null}
          </div>
          <StartLessonButton label={t("dashboard.continueLesson.button")} className="button sm" />
        </div>
      )}

      {!dashboard.activeSession && dashboard.dueReviews > 0 && (
        <div className="continue-banner" style={{ background: "var(--warn-light)", borderColor: "var(--warn)" }}>
          <div className="continue-text">
            <h3>🔄 {dashboard.dueReviews} {dashboard.dueReviews === 1 ? t("dashboard.dueReviews.itemSingular") : t("dashboard.dueReviews.itemPlural")}</h3>
            {dashboard.dueItemTexts && dashboard.dueItemTexts.length > 0 ? (
              <p>{dashboard.dueItemTexts.join(", ")}{dashboard.dueReviews > dashboard.dueItemTexts.length ? ` +${dashboard.dueReviews - dashboard.dueItemTexts.length} ${t("dashboard.dueReviews.moreSuffix")}` : ""}</p>
            ) : (
              <p>{t("dashboard.dueReviews.body")}</p>
            )}
          </div>
          <StartLessonButton label={t("dashboard.dueReviews.button")} className="button sm" />
        </div>
      )}

      <div className="grid cols-3">
        <div className="stat-card">
          <div className="stat-icon">📚</div>
          <div className="stat-label">{t("dashboard.stat.lessons")}</div>
          <div className="stat-value">{dashboard.completedLessons}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">🔄</div>
          <div className="stat-label">{t("dashboard.stat.reviews")}</div>
          <div className="stat-value" style={{ color: dashboard.dueReviews > 0 ? "var(--warn)" : "var(--success)" }}>
            {dashboard.dueReviews}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">🎯</div>
          <div className="stat-label">{t("dashboard.stat.focus")}</div>
          <div style={{ fontSize: "1rem", fontWeight: 700, marginTop: 8 }}>
            {dashboard.user.skillFocus.join(" · ")}
          </div>
        </div>
      </div>

      <div className="card stack">
        <div className="row between">
          <div>
            <h2>{t("dashboard.practiceRoom.chunkHeading")}</h2>
            <p className="muted small">{t("dashboard.practiceRoom.body")}</p>
          </div>
          <Link href="/review" className="button secondary sm">{t("dashboard.practiceRoom.chunkButton")}</Link>
        </div>
      </div>

      {dashboard.nextExercise && (
        <div className="card stack" style={{ borderLeft: "4px solid var(--accent, #63B3ED)" }}>
          <div className="row between wrap" style={{ gap: 8 }}>
            <div className="stack" style={{ gap: 4 }}>
              <h2 style={{ margin: 0 }}>{t("dashboard.recommended.heading")}</h2>
              <p className="muted small" style={{ margin: 0 }}>
                {t(
                  dashboard.nextExercise.kind === "srs_review" ? "dashboard.recommended.srsReview" :
                  dashboard.nextExercise.kind === "repair_drill" ? "dashboard.recommended.repairDrill" :
                  dashboard.nextExercise.kind === "scenario_continue" ? "dashboard.recommended.scenarioContinue" :
                  dashboard.nextExercise.kind === "transfer_task" ? "dashboard.recommended.transferTask" :
                  "dashboard.recommended.freeProduction"
                )}
              </p>
            </div>
            <StartLessonButton label={t("dashboard.recommended.startButton")} className="button sm" style={{ flexShrink: 0 }} />
          </div>
        </div>
      )}

      <div className="grid cols-2">
        <div className="card stack">
          <div className="row between">
            <h2>{t("dashboard.canDo.heading")}</h2>
            <Link href="/progress" className="button secondary sm">{t("dashboard.canDo.mapButton")}</Link>
          </div>
          <ul className="list">
            {dashboard.canDoStatements.map((item) => (
              <li key={item.id} className="list-item">
                <div className="row between">
                  <span style={{ fontSize: "0.9rem" }}>{item.statement}</span>
                  <span className={`pill ${masteryColors[item.masteryState] ?? "muted"}`} style={{ flexShrink: 0 }}>
                    {item.masteryState === "not_started" ? t("dashboard.mastery.notStarted") : item.masteryState === "in_progress" ? t("dashboard.mastery.inProgress") : t("dashboard.mastery.secure")}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="card stack">
          <h2>{t("dashboard.skillBalance.heading")}</h2>
          {Object.entries(dashboard.skillBalance).map(([skill, count]) => (
            <div key={skill} className="stack" style={{ gap: 6 }}>
              <div className="row between">
                <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                  {skillIcons[skill] ?? "•"} {skillNames[skill] ?? skill}
                </span>
                <span className="muted small">{count} {t("dashboard.skillBalance.lessonsUnit")}</span>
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
              <h2>{t("dashboard.practiceRoom.scenarioHeading")}</h2>
              <p className="muted small" style={{ marginTop: 4 }}>
                {t("dashboard.practiceRoom.scenarioBody")}
              </p>
            </div>
            <Link href="/practice-room" className="button sm" style={{ flexShrink: 0 }}>
              {t("dashboard.practiceRoom.openButton")}
            </Link>
          </div>
        </div>
      )}

      {dashboard.recentAttempts.length > 0 && (
        <div className="card stack">
          <div className="row between">
            <h2>{t("dashboard.recentAttempts.heading")}</h2>
            <Link href="/reviews" className="button secondary sm">{t("dashboard.recentAttempts.queueButton")}</Link>
          </div>
          <ul className="list">
            {dashboard.recentAttempts.map((attempt) => (
              <li key={attempt.id} className="list-item">
                <div className="row between">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                      {attempt.targetError === "none" ? t("dashboard.recentAttempts.correct") : `${t("dashboard.recentAttempts.issuePrefix")} ${attempt.targetError.replace(/_/g, " ")}`}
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
