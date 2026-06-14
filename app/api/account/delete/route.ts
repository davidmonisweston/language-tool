import { withApiAuth } from "@/app/_lib/withApiAuth";
import { eraseUserAccount } from "@/lib/auth/deletion";
import { getUserEmail } from "@/lib/auth/profile";
import { sendDeletionAlert } from "@/lib/email/send";
import { NextResponse } from "next/server";

export const POST = withApiAuth(async (_req, { userId }) => {
  // Capture the email and fire the admin alert BEFORE erasing — both are gone
  // once the account is deleted. Alert is best-effort (must not block or throw).
  const email = await getUserEmail(userId).catch(() => null);
  sendDeletionAlert({
    userId,
    userEmail: email,
    requestedAt: new Date().toISOString(),
  }).catch(() => {});

  // Irreversibly erase the account and all associated learner data.
  await eraseUserAccount(userId);

  return NextResponse.json({ ok: true, deleted: true });
});
