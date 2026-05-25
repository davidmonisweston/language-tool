// HTML email templates. Plain HTML strings — no @react-email dependency.
// All templates return { subject, html, text } for the Resend send() call.

import { DEFAULT_BRAND } from "@/lib/config/brand";
import type { CapErrorCode } from "@/lib/limits";

const PRODUCT = DEFAULT_BRAND.productName;
const SUPPORT = DEFAULT_BRAND.supportEmail;
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001").replace(/\/$/, "");

function wrap(body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${PRODUCT}</title>
</head>
<body style="font-family:system-ui,sans-serif;background:#f4f4f5;margin:0;padding:32px 16px">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#fff;border-radius:8px;padding:32px;border:1px solid #e4e4e7" cellpadding="0" cellspacing="0">
        <tr><td>
          <p style="margin:0 0 24px;font-size:1.1rem;font-weight:700;color:#18181b">${PRODUCT}</p>
          ${body}
          <hr style="border:none;border-top:1px solid #e4e4e7;margin:24px 0" />
          <p style="margin:0;font-size:0.8rem;color:#71717a">
            Questions? Reply to this email or contact
            <a href="mailto:${SUPPORT}" style="color:#3b82f6">${SUPPORT}</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ── Deletion alert (to admin) ─────────────────────────────────────────────────

export function deletionAlertTemplate(params: {
  userId: string;
  userEmail: string | null;
  requestedAt: string;
}) {
  const subject = `[${PRODUCT}] Data deletion request`;
  const html = wrap(`
    <h2 style="margin:0 0 16px;font-size:1.2rem;color:#18181b">Data deletion request received</h2>
    <p style="margin:0 0 12px;color:#3f3f46">A learner has submitted a data deletion request.</p>
    <table style="border-collapse:collapse;width:100%;margin-bottom:16px">
      <tr>
        <td style="padding:8px 12px;background:#f4f4f5;border-radius:4px 0 0 4px;font-weight:600;color:#3f3f46;white-space:nowrap">User ID</td>
        <td style="padding:8px 12px;background:#f9f9fb;font-family:monospace;font-size:0.9rem;color:#18181b">${params.userId}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;background:#f4f4f5;font-weight:600;color:#3f3f46">Email</td>
        <td style="padding:8px 12px;background:#f9f9fb;color:#18181b">${params.userEmail ?? "(not available)"}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;background:#f4f4f5;border-radius:0 0 0 4px;font-weight:600;color:#3f3f46">Requested at</td>
        <td style="padding:8px 12px;background:#f9f9fb;border-radius:0 0 4px 0;color:#18181b">${params.requestedAt}</td>
      </tr>
    </table>
    <p style="margin:0 0 8px;color:#3f3f46">Follow the runbook at <code>docs/runbooks/data-deletion.md</code> to process this request within 30 days.</p>
  `);
  const text = `Data deletion request\n\nUser ID: ${params.userId}\nEmail: ${params.userEmail ?? "(not available)"}\nRequested at: ${params.requestedAt}\n\nFollow docs/runbooks/data-deletion.md to process this within 30 days.`;
  return { subject, html, text };
}

// ── Welcome email (to new learner) ───────────────────────────────────────────

export function welcomeTemplate(params: {
  userEmail: string;
  displayName?: string | null;
}) {
  const name = params.displayName?.trim() || "there";
  const subject = `Welcome to ${PRODUCT}`;
  const html = wrap(`
    <h2 style="margin:0 0 16px;font-size:1.2rem;color:#18181b">You're all set, ${name}!</h2>
    <p style="margin:0 0 12px;color:#3f3f46">
      Your account is ready. Here's how to get the most out of your first session:
    </p>
    <ul style="margin:0 0 16px;padding-left:20px;color:#3f3f46;line-height:1.7">
      <li><strong>Start a lesson</strong> — pick up where your level assessment left you.</li>
      <li><strong>Practice daily</strong> — even 10 minutes a day compounds fast.</li>
      <li><strong>Try the conversation mode</strong> — Dutch comes alive when you have to say it out loud.</li>
    </ul>
    <p style="margin:0 0 20px;color:#3f3f46">
      Spaced repetition (SRS) automatically schedules reviews so you don't have to think about what to study — just show up.
    </p>
    <a href="${SITE_URL}/dashboard"
       style="display:inline-block;background:#3b82f6;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">
      Go to your dashboard →
    </a>
  `);
  const text = `Welcome to ${PRODUCT}, ${name}!\n\nYour account is ready. Start a lesson at ${SITE_URL}/dashboard\n\nTips:\n- Practice daily — even 10 minutes compounds.\n- Try conversation mode.\n- SRS handles review scheduling for you.\n`;
  return { subject, html, text };
}

// ── Cap warning (to learner) ─────────────────────────────────────────────────

const CAP_COPY: Record<CapErrorCode, { heading: string; body: string }> = {
  cap_grading_daily: {
    heading: "You've reached today's AI feedback limit",
    body: "You've used all your free AI feedback slots for today. Your limit resets at midnight. You can still browse lessons and review vocabulary in the meantime.",
  },
  cap_pronunciation_daily: {
    heading: "You've reached today's pronunciation limit",
    body: "You've used all your pronunciation assessment slots for today. Your limit resets at midnight. You can still practise writing exercises.",
  },
  cap_conversation_daily: {
    heading: "You've reached today's conversation limit",
    body: "You've used all your conversation sessions for today. Your limit resets at midnight.",
  },
  cap_cost_monthly: {
    heading: "You've reached your monthly practice limit",
    body: "You've used your full monthly free allocation. This resets at the start of next month. Contact us if you'd like to discuss an upgrade.",
  },
};

export function capWarningTemplate(params: {
  errorCode: CapErrorCode;
  resetsAt?: Date;
}) {
  const copy = CAP_COPY[params.errorCode];
  const resetNote = params.resetsAt
    ? `<p style="margin:0 0 12px;color:#3f3f46">Your limit resets on <strong>${params.resetsAt.toLocaleDateString("en-GB", { dateStyle: "long" })}</strong>.</p>`
    : "";
  const subject = `${PRODUCT}: ${copy.heading}`;
  const html = wrap(`
    <h2 style="margin:0 0 16px;font-size:1.2rem;color:#18181b">${copy.heading}</h2>
    <p style="margin:0 0 12px;color:#3f3f46">${copy.body}</p>
    ${resetNote}
    <a href="${SITE_URL}/dashboard"
       style="display:inline-block;background:#3b82f6;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">
      Back to your dashboard →
    </a>
  `);
  const text = `${copy.heading}\n\n${copy.body}\n${params.resetsAt ? `Resets on: ${params.resetsAt.toLocaleDateString("en-GB", { dateStyle: "long" })}\n` : ""}\nDashboard: ${SITE_URL}/dashboard`;
  return { subject, html, text };
}
