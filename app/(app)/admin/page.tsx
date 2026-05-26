import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/lib/auth/session";
import {
  checkIsAdmin,
  getAdminStats,
  type CohortReportRow,
  type UsageByOperation,
  type CapHitRow,
  type LatencyRow,
  type CostPerLearnerRow,
  type OrgRow,
  type ReferralCodeRow,
  type ConsentRates,
  type ConversationStats,
  type PronunciationScoreStats,
  type WauRow,
  type SkillMasteryStats,
  type ScenarioEngagementRow,
  type ChunkSrsStats,
  type RepairStats,
  type ConversationCostStats,
} from "@/lib/admin/stats";
import { CAPS } from "@/lib/limits";
import { MODELS } from "@/lib/providers/models";

export const dynamic = "force-dynamic";

function fmt(v: string | number | null, suffix = ""): string {
  if (v === null || v === undefined) return "—";
  return `${v}${suffix}`;
}

function pct(v: number | null): string {
  return v !== null ? `${Math.round(v)}%` : "—";
}

// ── Reusable table wrappers ───────────────────────────────────────────────────

function SectionCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="card stack">
      <div>
        <h2>{title}</h2>
        {subtitle && <p className="muted small">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

// ── Cohort table ──────────────────────────────────────────────────────────────

function CohortTable({ rows }: { rows: CohortReportRow[] }) {
  if (rows.length === 0) return <p className="muted small">No cohorts yet.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {(["Cohort", "Status", "Enrolled", "Activated", "Activation", "Day 1", "Day 7", "Writing", "Speaking", "Avg cost"] as const).map((h) => (
              <th key={h} style={{ textAlign: h === "Cohort" || h === "Status" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.cohort_id} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px" }}>
                <div style={{ fontWeight: 600 }}>{row.cohort_name}</div>
                <div className="muted small">{row.org_name}</div>
              </td>
              <td style={{ padding: "8px 10px" }}>
                <span className={`pill ${row.cohort_status === "active" ? "success" : "muted"}`} style={{ fontSize: "0.78rem" }}>{row.cohort_status}</span>
              </td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.enrolled}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.activated}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{fmt(row.activation_rate_pct, "%")}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{fmt(row.day1_rate_pct, "%")}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{fmt(row.day7_rate_pct, "%")}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.writing_attempts}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.speaking_attempts}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>£{Number(row.avg_cost_per_learner_gbp).toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── API usage table ───────────────────────────────────────────────────────────

const SERVICE_LABELS: Record<string, string> = { anthropic: "Anthropic", azure: "Azure", openai: "OpenAI" };
const UNIT_LABELS: Record<string, { input: string; output: string }> = {
  anthropic: { input: "input tokens", output: "output tokens" },
  azure:     { input: "audio sec",    output: "—" },
  openai:    { input: "input tokens", output: "output tokens" },
};

function UsageTable({ rows }: { rows: UsageByOperation[] }) {
  if (rows.length === 0) return <p className="muted small">No API usage recorded yet.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {(["Service", "Operation", "Calls", "Input units", "Output units", "Cost (GBP)", "p50 ms", "p95 ms"] as const).map((h) => (
              <th key={h} style={{ textAlign: h === "Service" || h === "Operation" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const labels = UNIT_LABELS[row.service] ?? { input: "units", output: "units" };
            return (
              <tr key={`${row.service}-${row.operation}`} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "8px 10px", fontWeight: 600 }}>{SERVICE_LABELS[row.service] ?? row.service}</td>
                <td style={{ padding: "8px 10px" }}>{row.operation}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.calls}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.inputUnits > 0 ? `${row.inputUnits.toLocaleString()} ${labels.input}` : "—"}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.outputUnits > 0 ? `${row.outputUnits.toLocaleString()} ${labels.output}` : "—"}</td>
                <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>£{row.costGbp.toFixed(4)}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.p50LatencyMs != null ? `${row.p50LatencyMs}` : "—"}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.p95LatencyMs != null ? `${row.p95LatencyMs}` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Cap hits table ────────────────────────────────────────────────────────────

function CapHitsTable({ rows }: { rows: CapHitRow[] }) {
  if (rows.length === 0) return <p className="muted small">No cap hit events in the last 14 days.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Day", "Events", "Users affected"].map((h) => (
              <th key={h} style={{ textAlign: h === "Day" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.day} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px" }}>{row.day}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.cap_hit_events}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.affected_users}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Latency table ─────────────────────────────────────────────────────────────

function LatencyTable({ rows, label }: { rows: LatencyRow[]; label: string }) {
  if (rows.length === 0) return <p className="muted small">No {label} data in the last 14 days.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Day", "Calls", "p50 ms", "p95 ms"].map((h) => (
              <th key={h} style={{ textAlign: h === "Day" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.day} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px" }}>{row.day}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.calls}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.p50_ms != null ? `${row.p50_ms}` : "—"}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.p95_ms != null ? `${row.p95_ms}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Cost per learner table ────────────────────────────────────────────────────

function CostPerLearnerTable({ rows }: { rows: CostPerLearnerRow[] }) {
  if (rows.length === 0) return <p className="muted small">No learner cost data yet.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Learner", "Calls", "Total cost (GBP)"].map((h) => (
              <th key={h} style={{ textAlign: h === "Learner" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.user_id} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px" }}>{row.email ?? <span className="muted">{row.user_id.slice(0, 8)}…</span>}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.total_calls}</td>
              <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>£{row.total_cost_gbp.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Organisations table ───────────────────────────────────────────────────────

function OrgsTable({ rows }: { rows: OrgRow[] }) {
  if (rows.length === 0) return <p className="muted small">No organisations yet.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Organisation", "Type", "Status", "Members"].map((h) => (
              <th key={h} style={{ textAlign: h === "Organisation" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px" }}>
                <div style={{ fontWeight: 600 }}>{row.name}</div>
                <div className="muted small">{row.slug}</div>
              </td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.type}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>
                <span className={`pill ${row.status === "active" ? "success" : "muted"}`} style={{ fontSize: "0.78rem" }}>{row.status}</span>
              </td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>
                {Object.entries(row.membersByRole).map(([role, count]) => (
                  <span key={role} style={{ marginLeft: 6 }}>{count} {role}</span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Referral codes table ──────────────────────────────────────────────────────

function ReferralCodesTable({ rows }: { rows: ReferralCodeRow[] }) {
  if (rows.length === 0) return <p className="muted small">No referral codes yet.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Code", "Campaign", "Max redemptions", "Expires"].map((h) => (
              <th key={h} style={{ textAlign: h === "Code" || h === "Campaign" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.code} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px", fontFamily: "monospace", fontWeight: 600 }}>{row.code}</td>
              <td style={{ padding: "8px 10px" }}>{row.campaign_name ?? <span className="muted">—</span>}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.max_redemptions ?? "∞"}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>
                {row.expires_at ? new Date(row.expires_at).toLocaleDateString("en-GB") : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Stat distribution mini-table ──────────────────────────────────────────────

function DistributionTable({ data, label }: { data: Record<string, number>; label: string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return <p className="muted small">No {label} data yet.</p>;
  const total = entries.reduce((s, [, n]) => s + n, 0);
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
      <tbody>
        {entries.map(([key, count]) => (
          <tr key={key} style={{ borderTop: "1px solid var(--border)" }}>
            <td style={{ padding: "6px 8px" }}>{key}</td>
            <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>{count}</td>
            <td style={{ padding: "6px 8px", textAlign: "right", color: "var(--muted)" }}>{Math.round((100 * count) / total)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Phase B: Hardest skills table ────────────────────────────────────────────

function HardestSkillsTable({ stats }: { stats: SkillMasteryStats }) {
  if (stats.hardestSkills.length === 0) {
    return <p className="muted small">No skill mastery data yet — complete some lessons to see this.</p>;
  }
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Skill", "Learners", "Avg mastery", "Avg error rate"].map((h) => (
              <th key={h} style={{ textAlign: h === "Skill" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stats.hardestSkills.map((row) => (
            <tr key={row.skillId} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px", fontFamily: "monospace", fontSize: "0.8rem" }}>{row.skillId}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.learnerCount}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>
                <span style={{ fontWeight: 600, color: row.avgMastery < 0.3 ? "var(--danger, #FC8181)" : row.avgMastery < 0.6 ? "var(--warn, #ED8936)" : "var(--success, #48BB78)" }}>
                  {Math.round(row.avgMastery * 100)}%
                </span>
              </td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{Math.round(row.avgErrorRate * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Phase B: Scenario engagement table ───────────────────────────────────────

function ScenarioEngagementTable({ rows }: { rows: ScenarioEngagementRow[] }) {
  if (rows.length === 0) {
    return <p className="muted small">No scenario engagement yet.</p>;
  }
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Scenario", "Learners", "Completions", "Avg mastery"].map((h) => (
              <th key={h} style={{ textAlign: h === "Scenario" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.scenarioId} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px", fontFamily: "monospace", fontSize: "0.8rem" }}>{row.scenarioId}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.learnerCount}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.completionCount}</td>
              <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>{Math.round(row.avgMastery * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Phase B: Repair / retry stat cards ───────────────────────────────────────

function RepairStatCards({ stats }: { stats: RepairStats }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {[
        { label: "Step attempts", value: stats.totalStepAttempts.toLocaleString(), sub: "all time" },
        { label: "Retry rate", value: stats.retryRate !== null ? `${Math.round(stats.retryRate)}%` : "—", sub: `${stats.retriedAttempts} retried` },
        { label: "1st-attempt pass", value: stats.firstAttemptSuccessRate !== null ? `${Math.round(stats.firstAttemptSuccessRate)}%` : "—", sub: "correct on first try" },
        { label: "Retry pass rate", value: stats.retrySuccessRate !== null ? `${Math.round(stats.retrySuccessRate)}%` : "—", sub: "correct after retry" },
      ].map(({ label, value, sub }) => (
        <div key={label}>
          <div className="muted small">{label}</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{value}</div>
          <div className="muted small">{sub}</div>
        </div>
      ))}
    </div>
  );
}

// ── Phase B: Chunk SRS stat cards ─────────────────────────────────────────────

function ChunkSrsCards({ stats }: { stats: ChunkSrsStats }) {
  return (
    <div className="grid cols-3">
      <div>
        <div className="muted small">Total chunk cards</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.totalCards}</div>
      </div>
      <div>
        <div className="muted small">Due for review now</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: stats.dueNow > 0 ? "var(--warn, #ED8936)" : undefined }}>
          {stats.dueNow}
        </div>
      </div>
      <div>
        <div className="muted small">Learners with due cards</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.learnersWithDueCards}</div>
      </div>
    </div>
  );
}

// ── WAU table ─────────────────────────────────────────────────────────────────

function WauTable({ rows }: { rows: WauRow[] }) {
  if (rows.length === 0) return <p className="muted small">No usage events yet.</p>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
      <thead>
        <tr>
          <th style={{ textAlign: "left", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>Week starting</th>
          <th style={{ textAlign: "right", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>Active users</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.week} style={{ borderTop: "1px solid var(--border)" }}>
            <td style={{ padding: "6px 8px" }}>{row.week}</td>
            <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>{row.active_users}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Consent rates ─────────────────────────────────────────────────────────────

function ConsentRatesTable({ data }: { data: ConsentRates }) {
  const entries = Object.entries(data);
  if (entries.length === 0) return <p className="muted small">No consent records yet.</p>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
      <thead>
        <tr style={{ borderBottom: "2px solid var(--border)" }}>
          {["Type", "Granted", "Total", "Rate"].map((h) => (
            <th key={h} style={{ textAlign: h === "Type" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map(([type, { granted, total }]) => (
          <tr key={type} style={{ borderTop: "1px solid var(--border)" }}>
            <td style={{ padding: "8px 10px" }}>{type}</td>
            <td style={{ padding: "8px 10px", textAlign: "right" }}>{granted}</td>
            <td style={{ padding: "8px 10px", textAlign: "right" }}>{total}</td>
            <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>{pct(total > 0 ? (100 * granted) / total : null)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Conversation stats ────────────────────────────────────────────────────────

function ConvStatsCards({ stats }: { stats: ConversationStats }) {
  const completionRate = stats.total > 0 ? Math.round((100 * stats.completed) / stats.total) : null;
  return (
    <div className="grid cols-3">
      <div>
        <div className="muted small">Total sessions</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.total}</div>
      </div>
      <div>
        <div className="muted small">Completed</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.completed}</div>
      </div>
      <div>
        <div className="muted small">Completion rate</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{completionRate !== null ? `${completionRate}%` : "—"}</div>
      </div>
    </div>
  );
}

// ── Pronunciation score stats ─────────────────────────────────────────────────

function PronScoreCards({ stats }: { stats: PronunciationScoreStats }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {[
        { label: "Accuracy", value: stats.avgAccuracy },
        { label: "Fluency", value: stats.avgFluency },
        { label: "Completeness", value: stats.avgCompleteness },
        { label: "Prosody", value: stats.avgProsody },
      ].map(({ label, value }) => (
        <div key={label}>
          <div className="muted small">{label}</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{value !== null ? value.toFixed(1) : "—"}</div>
        </div>
      ))}
    </div>
  );
}

// ── Conversation cost analytics ───────────────────────────────────────────────

function ConversationCostBreakdown({ stats }: { stats: ConversationCostStats }) {
  const rows = [
    { label: "Audio turns (TTS + STT)", op: "conversation_turn", cost: stats.turnGbp, calls: stats.totalTurnCalls, note: MODELS.openaiAudio },
    { label: "Realtime sessions (WebRTC)", op: "conversation_realtime_session", cost: stats.realtimeGbp, calls: stats.totalRealtimeSessions, note: `${MODELS.openaiRealtime} (estimate)` },
    { label: "Conversation grading", op: "conversation_grading", cost: stats.gradingGbp, calls: stats.totalGradingCalls, note: MODELS.anthropicGrading },
  ];
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <div>
          <div className="muted small">All-time conv. cost</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>£{stats.totalGbp.toFixed(4)}</div>
        </div>
        <div>
          <div className="muted small">This month</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>£{stats.thisMonthGbp.toFixed(4)}</div>
        </div>
        <div>
          <div className="muted small">Avg cost / session</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>
            {stats.avgCostPerSession !== null ? `£${stats.avgCostPerSession.toFixed(4)}` : "—"}
          </div>
        </div>
        <div>
          <div className="muted small">Avg turns / session</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>
            {stats.avgTurnsPerSession !== null ? stats.avgTurnsPerSession.toFixed(1) : "—"}
          </div>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--border)" }}>
              {["Component", "Model", "Calls", "Cost (GBP)", "% of conv. total"].map((h) => (
                <th key={h} style={{ textAlign: h === "Component" || h === "Model" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.op} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "8px 10px", fontWeight: 600 }}>{row.label}</td>
                <td style={{ padding: "8px 10px", fontFamily: "monospace", fontSize: "0.8rem", color: "var(--muted)" }}>{row.note}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.calls.toLocaleString()}</td>
                <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>£{row.cost.toFixed(4)}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>
                  {stats.totalGbp > 0 ? `${Math.round((row.cost / stats.totalGbp) * 100)}%` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ConversationTopSpendersTable({ rows }: { rows: ConversationCostStats["topSpenders"] }) {
  if (rows.length === 0) return <p className="muted small">No conversation usage recorded yet.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Learner", "Conv. cost (GBP)", "Audio turns", "Grading calls"].map((h) => (
              <th key={h} style={{ textAlign: h === "Learner" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.userId} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "8px 10px" }}>{row.email ?? <span className="muted">{row.userId.slice(0, 8)}…</span>}</td>
              <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>£{row.convCostGbp.toFixed(4)}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.turnCalls}</td>
              <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.gradingCalls}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CapProximityTable({ rows }: { rows: ConversationCostStats["usersNearCap"] }) {
  if (rows.length === 0) {
    return <p className="muted small">No users above 30% of their monthly cap (£{CAPS.MONTHLY_COST_GBP.toFixed(2)}).</p>;
  }
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {["Learner", "Month spend (GBP)", "% of cap", "Cap bar"].map((h) => (
              <th key={h} style={{ textAlign: h === "Learner" ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const pct = Math.min(100, Math.round(row.pctOfCap));
            const color = pct >= 90 ? "var(--danger, #FC8181)" : pct >= 60 ? "var(--warn, #ED8936)" : "var(--success, #48BB78)";
            return (
              <tr key={row.userId} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "8px 10px" }}>{row.email ?? <span className="muted">{row.userId.slice(0, 8)}…</span>}</td>
                <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>£{row.monthCostGbp.toFixed(4)}</td>
                <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700, color }}>{pct}%</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>
                  <div style={{ display: "inline-block", background: "var(--border)", borderRadius: 4, width: 80, height: 8, verticalAlign: "middle", position: "relative" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pct}%`, background: color, borderRadius: 4 }} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function AdminDashboardPage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/sign-in");

  const isAdmin = await checkIsAdmin(userId);
  if (!isAdmin) redirect("/dashboard");

  const stats = await getAdminStats();

  const funnelPct = stats.funnelTotal > 0
    ? Math.round((100 * stats.funnelStartedLesson) / stats.funnelTotal)
    : null;

  const totalDeletionRequests = Object.values(stats.deletionRequests).reduce((s, n) => s + n, 0);

  const pendingDeletions = stats.deletionRequests["requested"] ?? 0;

  return (
    <div className="page" style={{ maxWidth: 1100 }}>
      <div className="row between">
        <div>
          <h1 style={{ fontSize: "1.5rem", fontWeight: 800, letterSpacing: "-0.02em" }}>Admin</h1>
          <p className="muted small">Operations dashboard</p>
        </div>
        <span className="muted small">
          Refreshed{" "}
          {new Date(stats.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>

      {pendingDeletions > 0 && (
        <div style={{
          background: "var(--warning-bg, #fef9c3)",
          border: "1px solid var(--warning-border, #fde047)",
          borderRadius: 8,
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}>
          <span style={{ fontSize: "1.1rem" }}>⚠</span>
          <div>
            <strong>{pendingDeletions} data deletion {pendingDeletions === 1 ? "request" : "requests"} awaiting processing</strong>
            <span className="muted small" style={{ marginLeft: 8 }}>
              GDPR Article 12(3) requires completion within 30 days of <code>requested_at</code>.
              Follow <code>docs/runbooks/data-deletion.md</code>.
            </span>
          </div>
        </div>
      )}

      {/* ── Top stats ── */}
      <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <div className="stat-card">
          <div className="stat-label">Total users</div>
          <div className="stat-value">{stats.totalUsers}</div>
          <div className="muted small">+{stats.newUsersLast7d} this week</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Lessons started</div>
          <div className="stat-value">{stats.lessonAttemptsTotal}</div>
          <div className="muted small">{stats.lessonAttemptsLast7d} this week</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Lessons completed</div>
          <div className="stat-value">{stats.lessonAttemptsCompleted}</div>
          <div className="muted small">
            {stats.lessonAttemptsTotal > 0 ? Math.round((100 * stats.lessonAttemptsCompleted) / stats.lessonAttemptsTotal) : 0}% completion rate
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total AI cost</div>
          <div className="stat-value">£{stats.totalCostGbp.toFixed(2)}</div>
          <div className="muted small">all time</div>
        </div>
      </div>

      {/* ── Activity: DAU + WAU ── */}
      <div className="grid cols-2">
        <SectionCard title="Daily active users" subtitle="Last 14 days">
          {stats.dau.length === 0 ? (
            <p className="muted small">No usage events yet.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>Date</th>
                  <th style={{ textAlign: "right", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>Active users</th>
                </tr>
              </thead>
              <tbody>
                {stats.dau.map((row) => (
                  <tr key={row.day} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: "6px 8px" }}>{row.day}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>{row.active_users}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>

        <SectionCard title="Weekly active users" subtitle="Last 8 weeks">
          <WauTable rows={stats.wau} />
        </SectionCard>
      </div>

      {/* ── Funnel + Retention ── */}
      <div className="grid cols-2">
        <SectionCard title="Signup to first lesson">
          <div className="grid cols-2">
            <div>
              <div className="muted small">Signed up</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.funnelTotal}</div>
            </div>
            <div>
              <div className="muted small">Started a lesson</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>
                {stats.funnelStartedLesson}
                {funnelPct !== null && <span className="muted small" style={{ marginLeft: 6 }}>{funnelPct}%</span>}
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Retention">
          <div className="grid cols-2">
            <div>
              <div className="muted small">Day 1 return</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.day1RetentionPct !== null ? `${stats.day1RetentionPct}%` : "—"}</div>
            </div>
            <div>
              <div className="muted small">Day 7 return</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.day7RetentionPct !== null ? `${stats.day7RetentionPct}%` : "—"}</div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* ── Learner progress ── */}
      <div className="grid cols-3">
        <SectionCard title="CEFR band distribution">
          <DistributionTable data={stats.cefrBands} label="CEFR band" />
        </SectionCard>

        <SectionCard title="Vocab card states">
          <DistributionTable data={stats.vocabCardStates} label="vocab state" />
        </SectionCard>

        <SectionCard title="Conversation sessions">
          <ConvStatsCards stats={stats.conversationStats} />
        </SectionCard>
      </div>

      {/* ── Pronunciation scores ── */}
      {stats.pronunciationScoreStats.count > 0 && (
        <SectionCard title="Pronunciation scores" subtitle={`${stats.pronunciationScoreStats.count} assessments — averages (0–100)`}>
          <PronScoreCards stats={stats.pronunciationScoreStats} />
        </SectionCard>
      )}

      {/* ── Phase B: Repair / retry quality ── */}
      <SectionCard title="Step attempt quality" subtitle="First-attempt pass rate and repair loop effectiveness across all learners">
        <RepairStatCards stats={stats.repairStats} />
      </SectionCard>

      {/* ── Phase B: Skill mastery overview ── */}
      <div className="grid cols-2">
        <SectionCard
          title="Skill mastery — status distribution"
          subtitle={`${stats.skillMasteryStats.totalRecords} records across ${stats.skillMasteryStats.learnersWithData} learners`}
        >
          <DistributionTable data={stats.skillMasteryStats.byStatus} label="skill mastery status" />
        </SectionCard>

        <SectionCard title="Chunk SRS health" subtitle="Spaced-repetition cards across all learners">
          <ChunkSrsCards stats={stats.chunkSrsStats} />
        </SectionCard>
      </div>

      {/* ── Phase B: Hardest skills ── */}
      <SectionCard
        title="Hardest skills (bottom 10 by avg mastery)"
        subtitle="Skills where learners struggle most — ranked by average mastery score ascending"
      >
        <HardestSkillsTable stats={stats.skillMasteryStats} />
      </SectionCard>

      {/* ── Phase B: Scenario engagement ── */}
      <SectionCard title="Scenario engagement" subtitle="Which scenarios learners are practising, completions, and average mastery">
        <ScenarioEngagementTable rows={stats.scenarioEngagement} />
      </SectionCard>

      {/* ── Conversation cost analytics ── */}
      <SectionCard
        title="Conversation cost analytics"
        subtitle="Real cost breakdown for the audio conversation feature — TTS, STT, and grading. Audio turns use actual token counts from OpenAI; realtime sessions are estimates at session-start."
      >
        <ConversationCostBreakdown stats={stats.conversationCostStats} />
      </SectionCard>

      <div className="grid cols-2">
        <SectionCard title="Conversation — top spenders (all time)">
          <ConversationTopSpendersTable rows={stats.conversationCostStats.topSpenders} />
        </SectionCard>
        <SectionCard
          title="Users near monthly cost cap"
          subtitle={`Cap: £${CAPS.MONTHLY_COST_GBP.toFixed(2)}/month. Showing users at ≥30%.`}
        >
          <CapProximityTable rows={stats.conversationCostStats.usersNearCap} />
        </SectionCard>
      </div>

      {/* ── API usage & costs ── */}
      <SectionCard title="API usage &amp; costs" subtitle="All-time, broken down by provider and operation. Input/output units are tokens (Anthropic/OpenAI) or audio seconds (Azure).">
        <UsageTable rows={stats.usageByOperation} />
      </SectionCard>

      {/* ── Service health ── */}
      <div className="grid cols-2">
        <SectionCard title="AI grading latency" subtitle="Last 14 days">
          <LatencyTable rows={stats.gradingLatency} label="grading latency" />
        </SectionCard>

        <SectionCard title="Pronunciation assessment latency" subtitle="Last 14 days">
          <LatencyTable rows={stats.pronunciationLatency} label="pronunciation latency" />
        </SectionCard>
      </div>

      {stats.capHits.length > 0 && (
        <SectionCard title="Usage cap hits" subtitle="Last 14 days — days where learners hit daily/weekly caps">
          <CapHitsTable rows={stats.capHits} />
        </SectionCard>
      )}

      {/* ── Cost per learner ── */}
      <SectionCard title="Cost per learner" subtitle="Top 10 by all-time AI spend">
        <CostPerLearnerTable rows={stats.costPerLearner} />
      </SectionCard>

      {/* ── Organisations ── */}
      <SectionCard title="Organisations">
        <OrgsTable rows={stats.orgs} />
      </SectionCard>

      {/* ── Cohort report ── */}
      <SectionCard title="Cohort report">
        <CohortTable rows={stats.cohortReport} />
      </SectionCard>

      {/* ── Acquisition & compliance ── */}
      <div className="grid cols-2">
        <SectionCard title="Referral codes">
          <ReferralCodesTable rows={stats.referralCodes} />
        </SectionCard>

        <SectionCard title="UTM acquisition sources">
          {stats.utmSources.length === 0 ? (
            <p className="muted small">No UTM attribution data yet.</p>
          ) : (
            <DistributionTable
              data={Object.fromEntries(stats.utmSources.map((r) => [r.source, r.count]))}
              label="UTM source"
            />
          )}
        </SectionCard>
      </div>

      <div className="grid cols-2">
        <SectionCard title="Consent rates">
          <ConsentRatesTable data={stats.consentRates} />
        </SectionCard>

        <SectionCard title="Data deletion requests">
          {totalDeletionRequests === 0 ? (
            <p className="muted small">No deletion requests on record.</p>
          ) : (
            <DistributionTable data={stats.deletionRequests} label="deletion request" />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
