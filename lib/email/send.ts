// Fire-and-forget email senders. Never throw — email failure must not interrupt the learner.
// Each function is self-contained: it fetches data, builds the template, and sends.

import { getResend, FROM_ADDRESS, ADMIN_EMAIL } from "./client";
import { deletionAlertTemplate, welcomeTemplate, capWarningTemplate } from "./templates";
import { serviceClient } from "@/lib/supabase";
import type { CapErrorCode } from "@/lib/limits";

async function send(opts: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  try {
    const { error } = await getResend().emails.send({
      from: FROM_ADDRESS,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
    if (error) console.error(JSON.stringify({ level: "error", msg: "resend send failed", error }));
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "resend unexpected error", err: String(err) }));
  }
}

// ── Admin alerts ──────────────────────────────────────────────────────────────

export async function sendDeletionAlert(params: {
  userId: string;
  userEmail: string | null;
  requestedAt: string;
}): Promise<void> {
  const tmpl = deletionAlertTemplate(params);
  await send({ to: ADMIN_EMAIL, ...tmpl });
}

// ── Learner emails ────────────────────────────────────────────────────────────

export async function sendWelcomeEmail(params: {
  userEmail: string;
  displayName?: string | null;
}): Promise<void> {
  const tmpl = welcomeTemplate(params);
  await send({ to: params.userEmail, ...tmpl });
}

export async function sendCapWarning(params: {
  userId: string;
  errorCode: CapErrorCode;
  resetsAt?: Date;
}): Promise<void> {
  // Fetch the learner's email — best effort; if not found, skip silently.
  const { data } = await serviceClient()
    .from("profiles")
    .select("email")
    .eq("id", params.userId)
    .maybeSingle();

  if (!data?.email) return;

  const tmpl = capWarningTemplate({ errorCode: params.errorCode, resetsAt: params.resetsAt });
  await send({ to: data.email, ...tmpl });
}
