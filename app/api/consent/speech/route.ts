import { NextResponse } from "next/server";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { hasConsent } from "@/lib/auth/consent";

/**
 * Whether the learner currently grants speech processing. Speaking screens
 * check this before asking for the microphone; the speech routes still
 * enforce consent themselves.
 */
export const GET = withApiAuth(async (_request, { userId }) => {
  return NextResponse.json({ granted: await hasConsent(userId, "speech_processing") });
});
