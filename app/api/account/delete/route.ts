import { withApiAuth } from "@/app/_lib/withApiAuth";
import {
  requestDataDeletion,
  getActiveDeletionRequest,
} from "@/lib/auth/deletion";
import { getUserEmail } from "@/lib/auth/profile";
import { sendDeletionAlert } from "@/lib/email/send";
import { errorEnvelope } from "@/lib/errors";
import { NextResponse } from "next/server";

export const POST = withApiAuth(async (_req, { userId }) => {
  const existing = await getActiveDeletionRequest(userId);
  if (existing) {
    return NextResponse.json({ ok: true, alreadyRequested: true });
  }

  const ok = await requestDataDeletion(userId);
  if (!ok) {
    return NextResponse.json(
      errorEnvelope("unknown", "Could not submit your request. Please try again."),
      { status: 500 }
    );
  }

  // Best-effort admin alert — fire-and-forget, must not block or throw.
  getUserEmail(userId).then((email) =>
    sendDeletionAlert({
      userId,
      userEmail: email,
      requestedAt: new Date().toISOString(),
    }).catch(() => {})
  ).catch(() => {});

  return NextResponse.json({ ok: true, alreadyRequested: false });
});
