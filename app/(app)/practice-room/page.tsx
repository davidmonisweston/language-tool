import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth/session";
import { DEFAULT_FEATURES } from "@/lib/config/features";
import { getAppStateForUser } from "@/lib/store";
import { pickScenarioVariant } from "@/lib/logic";
import { StartLessonButton } from "@/components/start-lesson-button";
import type { Lesson } from "@/lib/types";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

export default async function PracticeRoomPage() {
  const t = await getTranslations("practiceRoom");
  const userId = await requireAuth();

  if (!DEFAULT_FEATURES.scenarioMode) {
    notFound();
  }

  const state = await getAppStateForUser(userId);
  const scenarioLessons = state.lessons.filter(
    (l) => l.lessonGenre === "scenario_attempt" && l.published
  );

  // Group by scenarioId. Lessons without a scenarioId fall back to their own id.
  const families = new Map<string, Lesson[]>();
  for (const lesson of scenarioLessons) {
    const key = lesson.scenarioId ?? lesson.id;
    const group = families.get(key) ?? [];
    group.push(lesson);
    families.set(key, group);
  }

  // For each family, pick the variant the learner should currently attempt.
  const familyTiles = [...families.entries()].map(([key, lessons]) => {
    const sorted = [...lessons].sort(
      (a, b) => (a.scenarioVariantOrder ?? 0) - (b.scenarioVariantOrder ?? 0)
    );
    const hasVariants = sorted.some((l) => typeof l.scenarioVariantOrder === "number");
    if (!hasVariants) {
      return { key, lesson: sorted[0], totalVariants: 1, currentVariant: 1 };
    }
    const scenarioId = sorted[0].scenarioId!;
    const variantOrder = pickScenarioVariant(state, userId, scenarioId);
    const lesson =
      sorted.find((l) => l.scenarioVariantOrder === variantOrder) ?? sorted[0];
    return {
      key,
      lesson,
      totalVariants: sorted.length,
      currentVariant: lesson.scenarioVariantOrder ?? 1,
    };
  });

  const sectionLabels: Record<string, string> = {
    "a2-ch-4": t("sectionHealthAppointments"),
    "b1-ch-2": t("sectionWorkProfessional"),
    "b1-ch-4": t("sectionHealthAppointments"),
    "b1-ch-8": t("sectionSocialRelationships"),
  };

  return (
    <div className="page">
      <section className="hero">
        <h1>{t("heading")}</h1>
        <p className="muted">{t("intro")}</p>
      </section>

      <div className="card stack">
        <h2>{t("scenariosHeading")}</h2>
        <ul className="list">
          {familyTiles.map(({ key, lesson, totalVariants, currentVariant }) => (
            <li key={key} className="list-item">
              <div className="row between" style={{ alignItems: "flex-start", gap: 16 }}>
                <div className="stack" style={{ gap: 4 }}>
                  <div style={{ fontWeight: 600 }}>{lesson.title}</div>
                  <div className="muted small">
                    {sectionLabels[lesson.sectionId] ?? lesson.chapterLabel}
                    {" · "}
                    {lesson.targetSkills.join(", ")}
                    {totalVariants > 1 && ` · ${t("variantLabel", { current: currentVariant, total: totalVariants })}`}
                  </div>
                </div>
                <StartLessonButton lessonId={lesson.id} label={t("startLabel")} />
              </div>
            </li>
          ))}
        </ul>

        {familyTiles.length === 0 && (
          <p className="muted">{t("noScenarios")}</p>
        )}
      </div>

      <div className="card stack muted" style={{ fontSize: "0.9rem" }}>
        <strong>{t("howItWorksHeading")}</strong>
        <p>{t("howItWorksBody")}</p>
      </div>
    </div>
  );
}
