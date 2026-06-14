import { NextResponse } from "next/server";
import { getAppStateForUser } from "@/lib/store";
import { chooseNextExercise } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";

export const GET = withApiAuth(async (request, { userId }) => {
  const url = new URL(request.url);
  const currentScenarioId = url.searchParams.get("scenarioId") ?? undefined;
  const focusSkills = url.searchParams.get("focusSkills")?.split(",").filter(Boolean) ?? [];
  const hasHighSeverityIssue = url.searchParams.get("hasHighSeverityIssue") === "true";

  const state = await getAppStateForUser(userId);
  const user = state.users[0];

  const next = chooseNextExercise(state, {
    userId,
    currentScenarioId,
    recentFocusSkillIds: focusSkills,
    hasUndrilledHighSeverityIssue: hasHighSeverityIssue,
    cefrBand: user?.currentBand ?? "A2 Consolidation",
  });

  return NextResponse.json({ ok: true, next });
});
