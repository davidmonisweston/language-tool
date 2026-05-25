import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { getAppStateForUser } from "@/lib/store";
import { chooseNextExercise } from "@/lib/logic";
import { handleApiError } from "@/app/_lib/api";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
    }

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
  } catch (error) {
    return handleApiError(error);
  }
}
