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
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

type T = Awaited<ReturnType<typeof getTranslations<"admin">>>;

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

function CohortTable({ rows, t }: { rows: CohortReportRow[]; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noCohorts")}</p>;
  const headers = [
    { key: "cohort",      label: t("table.cohort"),     left: true },
    { key: "status",      label: t("table.status"),     left: true },
    { key: "enrolled",    label: t("table.enrolled"),   left: false },
    { key: "activated",   label: t("table.activated"),  left: false },
    { key: "activation",  label: t("table.activation"), left: false },
    { key: "day1",        label: t("table.day1"),       left: false },
    { key: "day7",        label: t("table.day7"),       left: false },
    { key: "writing",     label: t("table.writing"),    left: false },
    { key: "speaking",    label: t("table.speaking"),   left: false },
    { key: "avgCost",     label: t("table.avgCost"),    left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{label}</th>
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

// Service names are proper nouns — kept as-is in JSX
const SERVICE_LABELS: Record<string, string> = { anthropic: "Anthropic", azure: "Azure", openai: "OpenAI" };

function UsageTable({ rows, t }: { rows: UsageByOperation[]; t: T }) {
  const unitLabels = {
    anthropic: { input: t("units.inputTokens"), output: t("units.outputTokens") },
    azure:     { input: t("units.audioSec"),    output: "—" },
    openai:    { input: t("units.inputTokens"), output: t("units.outputTokens") },
  } as Record<string, { input: string; output: string }>;

  if (rows.length === 0) return <p className="muted small">{t("empty.noApiUsage")}</p>;
  const headers = [
    { key: "service",      label: t("table.service"),      left: true  },
    { key: "operation",    label: t("table.operation"),    left: true  },
    { key: "calls",        label: t("table.calls"),        left: false },
    { key: "inputUnits",   label: t("table.inputUnits"),   left: false },
    { key: "outputUnits",  label: t("table.outputUnits"),  left: false },
    { key: "costGbp",      label: t("table.costGbp"),      left: false },
    { key: "p50ms",        label: t("table.p50ms"),        left: false },
    { key: "p95ms",        label: t("table.p95ms"),        left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const labels = unitLabels[row.service] ?? { input: t("units.inputTokens"), output: t("units.outputTokens") };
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

function CapHitsTable({ rows, t }: { rows: CapHitRow[]; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noCapHits")}</p>;
  const headers = [
    { key: "day",           label: t("table.day"),          left: true  },
    { key: "events",        label: t("table.events"),       left: false },
    { key: "usersAffected", label: t("table.usersAffected"),left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{label}</th>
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

function LatencyTable({ rows, label, t }: { rows: LatencyRow[]; label: string; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noLatencyData", { label })}</p>;
  const headers = [
    { key: "day",   label: t("table.day"),   left: true  },
    { key: "calls", label: t("table.calls"), left: false },
    { key: "p50ms", label: t("table.p50ms"), left: false },
    { key: "p95ms", label: t("table.p95ms"), left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label: h, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{h}</th>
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

function CostPerLearnerTable({ rows, t }: { rows: CostPerLearnerRow[]; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noLearnerCost")}</p>;
  const headers = [
    { key: "learner",      label: t("table.learner"),      left: true  },
    { key: "calls",        label: t("table.calls"),        left: false },
    { key: "totalCostGbp", label: t("table.totalCostGbp"), left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{label}</th>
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

function OrgsTable({ rows, t }: { rows: OrgRow[]; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noOrgs")}</p>;
  const headers = [
    { key: "organisation", label: t("table.organisation"), left: true  },
    { key: "type",         label: t("table.type"),         left: false },
    { key: "status",       label: t("table.status"),       left: false },
    { key: "members",      label: t("table.members"),      left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{label}</th>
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

function ReferralCodesTable({ rows, t }: { rows: ReferralCodeRow[]; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noReferralCodes")}</p>;
  const headers = [
    { key: "code",            label: t("table.code"),           left: true  },
    { key: "campaign",        label: t("table.campaign"),       left: true  },
    { key: "maxRedemptions",  label: t("table.maxRedemptions"), left: false },
    { key: "expires",         label: t("table.expires"),        left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{label}</th>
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

function DistributionTable({ data, label, t }: { data: Record<string, number>; label: string; t: T }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return <p className="muted small">{t("empty.noDistributionData", { label })}</p>;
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

function HardestSkillsTable({ stats, t }: { stats: SkillMasteryStats; t: T }) {
  if (stats.hardestSkills.length === 0) {
    return <p className="muted small">{t("empty.noSkillMastery")}</p>;
  }
  const headers = [
    { key: "skill",        label: t("table.skill"),        left: true  },
    { key: "learners",     label: t("table.learners"),     left: false },
    { key: "avgMastery",   label: t("table.avgMastery"),   left: false },
    { key: "avgErrorRate", label: t("table.avgErrorRate"), left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{label}</th>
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

function ScenarioEngagementTable({ rows, t }: { rows: ScenarioEngagementRow[]; t: T }) {
  if (rows.length === 0) {
    return <p className="muted small">{t("empty.noScenarioEngagement")}</p>;
  }
  const headers = [
    { key: "scenario",    label: t("table.scenario"),    left: true  },
    { key: "learners",    label: t("table.learners"),    left: false },
    { key: "completions", label: t("table.completions"), left: false },
    { key: "avgMastery",  label: t("table.avgMastery"),  left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{label}</th>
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

function RepairStatCards({ stats, t }: { stats: RepairStats; t: T }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {[
        { label: t("repair.stepAttempts"), value: stats.totalStepAttempts.toLocaleString(), sub: t("repair.allTime") },
        { label: t("repair.retryRate"), value: stats.retryRate !== null ? `${Math.round(stats.retryRate)}%` : "—", sub: t("repair.retriedSub", { count: stats.retriedAttempts }) },
        { label: t("repair.firstAttemptPass"), value: stats.firstAttemptSuccessRate !== null ? `${Math.round(stats.firstAttemptSuccessRate)}%` : "—", sub: t("repair.firstAttemptSub") },
        { label: t("repair.retryPassRate"), value: stats.retrySuccessRate !== null ? `${Math.round(stats.retrySuccessRate)}%` : "—", sub: t("repair.retryPassSub") },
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

function ChunkSrsCards({ stats, t }: { stats: ChunkSrsStats; t: T }) {
  return (
    <div className="grid cols-3">
      <div>
        <div className="muted small">{t("chunk.totalCards")}</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.totalCards}</div>
      </div>
      <div>
        <div className="muted small">{t("chunk.dueForReview")}</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: stats.dueNow > 0 ? "var(--warn, #ED8936)" : undefined }}>
          {stats.dueNow}
        </div>
      </div>
      <div>
        <div className="muted small">{t("chunk.learnersWithDue")}</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.learnersWithDueCards}</div>
      </div>
    </div>
  );
}

// ── WAU table ─────────────────────────────────────────────────────────────────

function WauTable({ rows, t }: { rows: WauRow[]; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noUsageEvents")}</p>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
      <thead>
        <tr>
          <th style={{ textAlign: "left", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>{t("table.weekStarting")}</th>
          <th style={{ textAlign: "right", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>{t("table.activeUsers")}</th>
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

function ConsentRatesTable({ data, t }: { data: ConsentRates; t: T }) {
  const entries = Object.entries(data);
  if (entries.length === 0) return <p className="muted small">{t("empty.noConsent")}</p>;
  const headers = [
    { key: "type",    label: t("table.consentType"), left: true  },
    { key: "granted", label: t("table.granted"),     left: false },
    { key: "total",   label: t("table.total"),       left: false },
    { key: "rate",    label: t("table.rate"),        left: false },
  ];
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
      <thead>
        <tr style={{ borderBottom: "2px solid var(--border)" }}>
          {headers.map(({ key, label, left }) => (
            <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700 }}>{label}</th>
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

function ConvStatsCards({ stats, t }: { stats: ConversationStats; t: T }) {
  const completionRate = stats.total > 0 ? Math.round((100 * stats.completed) / stats.total) : null;
  return (
    <div className="grid cols-3">
      <div>
        <div className="muted small">{t("conv.totalSessions")}</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.total}</div>
      </div>
      <div>
        <div className="muted small">{t("conv.completed")}</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{stats.completed}</div>
      </div>
      <div>
        <div className="muted small">{t("conv.completionRate")}</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{completionRate !== null ? `${completionRate}%` : "—"}</div>
      </div>
    </div>
  );
}

// ── Pronunciation score stats ─────────────────────────────────────────────────

function PronScoreCards({ stats, t }: { stats: PronunciationScoreStats; t: T }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {[
        { label: t("pron.accuracy"),     value: stats.avgAccuracy },
        { label: t("pron.fluency"),      value: stats.avgFluency },
        { label: t("pron.completeness"), value: stats.avgCompleteness },
        { label: t("pron.prosody"),      value: stats.avgProsody },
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

function ConversationCostBreakdown({ stats, t }: { stats: ConversationCostStats; t: T }) {
  const rows = [
    { label: t("convCost.audioTurns"),        op: "conversation_turn",            cost: stats.turnGbp,      calls: stats.totalTurnCalls,       note: MODELS.openaiAudio },
    { label: t("convCost.realtimeSessions"),  op: "conversation_realtime_session", cost: stats.realtimeGbp,  calls: stats.totalRealtimeSessions, note: `${MODELS.openaiRealtime} (estimate)` },
    { label: t("convCost.conversationGrading"), op: "conversation_grading",        cost: stats.gradingGbp,   calls: stats.totalGradingCalls,    note: MODELS.anthropicGrading },
  ];
  const headers = [
    { key: "component",      label: t("table.component"),     left: true  },
    { key: "model",          label: t("table.model"),         left: true  },
    { key: "calls",          label: t("table.calls"),         left: false },
    { key: "costGbp",        label: t("table.costGbp"),       left: false },
    { key: "pctOfConvTotal", label: t("table.pctOfConvTotal"), left: false },
  ];
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <div>
          <div className="muted small">{t("convCost.allTimeCost")}</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>£{stats.totalGbp.toFixed(4)}</div>
        </div>
        <div>
          <div className="muted small">{t("convCost.thisMonth")}</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>£{stats.thisMonthGbp.toFixed(4)}</div>
        </div>
        <div>
          <div className="muted small">{t("convCost.avgCostPerSession")}</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>
            {stats.avgCostPerSession !== null ? `£${stats.avgCostPerSession.toFixed(4)}` : "—"}
          </div>
        </div>
        <div>
          <div className="muted small">{t("convCost.avgTurnsPerSession")}</div>
          <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>
            {stats.avgTurnsPerSession !== null ? stats.avgTurnsPerSession.toFixed(1) : "—"}
          </div>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--border)" }}>
              {headers.map(({ key, label, left }) => (
                <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{label}</th>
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

function ConversationTopSpendersTable({ rows, t }: { rows: ConversationCostStats["topSpenders"]; t: T }) {
  if (rows.length === 0) return <p className="muted small">{t("empty.noConvUsage")}</p>;
  const headers = [
    { key: "learner",      label: t("table.learner"),      left: true  },
    { key: "convCostGbp",  label: t("table.convCostGbp"),  left: false },
    { key: "audioTurns",   label: t("table.audioTurns"),   left: false },
    { key: "gradingCalls", label: t("table.gradingCalls"), left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{label}</th>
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

function CapProximityTable({ rows, t }: { rows: ConversationCostStats["usersNearCap"]; t: T }) {
  if (rows.length === 0) {
    return <p className="muted small">{t("empty.noUsersNearCap", { cap: CAPS.MONTHLY_COST_GBP.toFixed(2) })}</p>;
  }
  const headers = [
    { key: "learner",       label: t("table.learner"),        left: true  },
    { key: "monthSpendGbp", label: t("table.monthSpendGbp"),  left: false },
    { key: "pctOfCap",      label: t("table.pctOfCap"),       left: false },
    { key: "capBar",        label: t("table.capBar"),         left: false },
  ];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid var(--border)" }}>
            {headers.map(({ key, label, left }) => (
              <th key={key} style={{ textAlign: left ? "left" : "right", padding: "6px 10px", color: "var(--muted)", fontWeight: 700, whiteSpace: "nowrap" }}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const pctVal = Math.min(100, Math.round(row.pctOfCap));
            const color = pctVal >= 90 ? "var(--danger, #FC8181)" : pctVal >= 60 ? "var(--warn, #ED8936)" : "var(--success, #48BB78)";
            return (
              <tr key={row.userId} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "8px 10px" }}>{row.email ?? <span className="muted">{row.userId.slice(0, 8)}…</span>}</td>
                <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600 }}>£{row.monthCostGbp.toFixed(4)}</td>
                <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700, color }}>{pctVal}%</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>
                  <div style={{ display: "inline-block", background: "var(--border)", borderRadius: 4, width: 80, height: 8, verticalAlign: "middle", position: "relative" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pctVal}%`, background: color, borderRadius: 4 }} />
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
  const t = await getTranslations("admin");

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
          <h1 style={{ fontSize: "1.5rem", fontWeight: 800, letterSpacing: "-0.02em" }}>{t("heading")}</h1>
          <p className="muted small">{t("subheading")}</p>
        </div>
        <span className="muted small">
          {t("refreshedAt")}{" "}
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
            <strong>{t("alert.pendingDeletions", { count: pendingDeletions })}</strong>
            <span className="muted small" style={{ marginLeft: 8 }}>
              {t("alert.gdprNote")}
            </span>
          </div>
        </div>
      )}

      {/* ── Top stats ── */}
      <div className="grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <div className="stat-card">
          <div className="stat-label">{t("stat.totalUsers")}</div>
          <div className="stat-value">{stats.totalUsers}</div>
          <div className="muted small">{t("stat.newUsersThisWeek", { count: stats.newUsersLast7d })}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t("stat.lessonsStarted")}</div>
          <div className="stat-value">{stats.lessonAttemptsTotal}</div>
          <div className="muted small">{t("stat.lessonsStartedThisWeek", { count: stats.lessonAttemptsLast7d })}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t("stat.lessonsCompleted")}</div>
          <div className="stat-value">{stats.lessonAttemptsCompleted}</div>
          <div className="muted small">
            {t("stat.completionRate", { pct: stats.lessonAttemptsTotal > 0 ? Math.round((100 * stats.lessonAttemptsCompleted) / stats.lessonAttemptsTotal) : 0 })}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t("stat.totalAiCost")}</div>
          <div className="stat-value">£{stats.totalCostGbp.toFixed(2)}</div>
          <div className="muted small">{t("stat.allTime")}</div>
        </div>
      </div>

      {/* ── Activity: DAU + WAU ── */}
      <div className="grid cols-2">
        <SectionCard title={t("section.dailyActiveUsers")} subtitle={t("section.last14Days")}>
          {stats.dau.length === 0 ? (
            <p className="muted small">{t("empty.noUsageEvents")}</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>{t("table.date")}</th>
                  <th style={{ textAlign: "right", padding: "4px 8px", color: "var(--muted)", fontWeight: 700 }}>{t("table.activeUsers")}</th>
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

        <SectionCard title={t("section.weeklyActiveUsers")} subtitle={t("section.last8Weeks")}>
          <WauTable rows={stats.wau} t={t} />
        </SectionCard>
      </div>

      {/* ── Funnel + Retention ── */}
      <div className="grid cols-2">
        <SectionCard title={t("section.signupToFirstLesson")}>
          <div className="grid cols-2">
            <div>
              <div className="muted small">{t("funnel.signedUp")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.funnelTotal}</div>
            </div>
            <div>
              <div className="muted small">{t("funnel.startedLesson")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>
                {stats.funnelStartedLesson}
                {funnelPct !== null && <span className="muted small" style={{ marginLeft: 6 }}>{funnelPct}%</span>}
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title={t("section.retention")}>
          <div className="grid cols-2">
            <div>
              <div className="muted small">{t("funnel.day1Return")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.day1RetentionPct !== null ? `${stats.day1RetentionPct}%` : "—"}</div>
            </div>
            <div>
              <div className="muted small">{t("funnel.day7Return")}</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.day7RetentionPct !== null ? `${stats.day7RetentionPct}%` : "—"}</div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* ── Learner progress ── */}
      <div className="grid cols-3">
        <SectionCard title={t("section.cefrBands")}>
          <DistributionTable data={stats.cefrBands} label="CEFR band" t={t} />
        </SectionCard>

        <SectionCard title={t("section.vocabCardStates")}>
          <DistributionTable data={stats.vocabCardStates} label="vocab state" t={t} />
        </SectionCard>

        <SectionCard title={t("section.conversationSessions")}>
          <ConvStatsCards stats={stats.conversationStats} t={t} />
        </SectionCard>
      </div>

      {/* ── Pronunciation scores ── */}
      {stats.pronunciationScoreStats.count > 0 && (
        <SectionCard
          title={t("section.pronunciationScores")}
          subtitle={t("section.pronunciationScoresSubtitle", { count: stats.pronunciationScoreStats.count })}
        >
          <PronScoreCards stats={stats.pronunciationScoreStats} t={t} />
        </SectionCard>
      )}

      {/* ── Phase B: Repair / retry quality ── */}
      <SectionCard title={t("section.stepAttemptQuality")} subtitle={t("section.stepAttemptQualitySubtitle")}>
        <RepairStatCards stats={stats.repairStats} t={t} />
      </SectionCard>

      {/* ── Phase B: Skill mastery overview ── */}
      <div className="grid cols-2">
        <SectionCard
          title={t("section.skillMasteryDistribution")}
          subtitle={t("section.skillMasteryDistributionSubtitle", {
            records: stats.skillMasteryStats.totalRecords,
            learners: stats.skillMasteryStats.learnersWithData,
          })}
        >
          <DistributionTable data={stats.skillMasteryStats.byStatus} label="skill mastery status" t={t} />
        </SectionCard>

        <SectionCard title={t("section.chunkSrsHealth")} subtitle={t("section.chunkSrsHealthSubtitle")}>
          <ChunkSrsCards stats={stats.chunkSrsStats} t={t} />
        </SectionCard>
      </div>

      {/* ── Phase B: Hardest skills ── */}
      <SectionCard
        title={t("section.hardestSkills")}
        subtitle={t("section.hardestSkillsSubtitle")}
      >
        <HardestSkillsTable stats={stats.skillMasteryStats} t={t} />
      </SectionCard>

      {/* ── Phase B: Scenario engagement ── */}
      <SectionCard title={t("section.scenarioEngagement")} subtitle={t("section.scenarioEngagementSubtitle")}>
        <ScenarioEngagementTable rows={stats.scenarioEngagement} t={t} />
      </SectionCard>

      {/* ── Conversation cost analytics ── */}
      <SectionCard
        title={t("section.conversationCostAnalytics")}
        subtitle={t("section.conversationCostAnalyticsSubtitle")}
      >
        <ConversationCostBreakdown stats={stats.conversationCostStats} t={t} />
      </SectionCard>

      <div className="grid cols-2">
        <SectionCard title={t("section.conversationTopSpenders")}>
          <ConversationTopSpendersTable rows={stats.conversationCostStats.topSpenders} t={t} />
        </SectionCard>
        <SectionCard
          title={t("section.usersNearCap")}
          subtitle={t("section.usersNearCapSubtitle", { cap: CAPS.MONTHLY_COST_GBP.toFixed(2) })}
        >
          <CapProximityTable rows={stats.conversationCostStats.usersNearCap} t={t} />
        </SectionCard>
      </div>

      {/* ── API usage & costs ── */}
      <SectionCard title={t("section.apiUsage")} subtitle={t("section.apiUsageSubtitle")}>
        <UsageTable rows={stats.usageByOperation} t={t} />
      </SectionCard>

      {/* ── Service health ── */}
      <div className="grid cols-2">
        <SectionCard title={t("section.gradingLatency")} subtitle={t("section.last14Days")}>
          <LatencyTable rows={stats.gradingLatency} label="grading latency" t={t} />
        </SectionCard>

        <SectionCard title={t("section.pronunciationLatency")} subtitle={t("section.last14Days")}>
          <LatencyTable rows={stats.pronunciationLatency} label="pronunciation latency" t={t} />
        </SectionCard>
      </div>

      {stats.capHits.length > 0 && (
        <SectionCard title={t("section.capHits")} subtitle={t("section.capHitsSubtitle")}>
          <CapHitsTable rows={stats.capHits} t={t} />
        </SectionCard>
      )}

      {/* ── Cost per learner ── */}
      <SectionCard title={t("section.costPerLearner")} subtitle={t("section.costPerLearnerSubtitle")}>
        <CostPerLearnerTable rows={stats.costPerLearner} t={t} />
      </SectionCard>

      {/* ── Organisations ── */}
      <SectionCard title={t("section.organisations")}>
        <OrgsTable rows={stats.orgs} t={t} />
      </SectionCard>

      {/* ── Cohort report ── */}
      <SectionCard title={t("section.cohortReport")}>
        <CohortTable rows={stats.cohortReport} t={t} />
      </SectionCard>

      {/* ── Acquisition & compliance ── */}
      <div className="grid cols-2">
        <SectionCard title={t("section.referralCodes")}>
          <ReferralCodesTable rows={stats.referralCodes} t={t} />
        </SectionCard>

        <SectionCard title={t("section.utmSources")}>
          {stats.utmSources.length === 0 ? (
            <p className="muted small">{t("empty.noUtm")}</p>
          ) : (
            <DistributionTable
              data={Object.fromEntries(stats.utmSources.map((r) => [r.source, r.count]))}
              label="UTM source"
              t={t}
            />
          )}
        </SectionCard>
      </div>

      <div className="grid cols-2">
        <SectionCard title={t("section.consentRates")}>
          <ConsentRatesTable data={stats.consentRates} t={t} />
        </SectionCard>

        <SectionCard title={t("section.dataDeletionRequests")}>
          {totalDeletionRequests === 0 ? (
            <p className="muted small">{t("empty.noDeletionRequests")}</p>
          ) : (
            <DistributionTable data={stats.deletionRequests} label="deletion request" t={t} />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
