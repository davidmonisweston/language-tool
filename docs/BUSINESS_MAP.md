# Business Map

A one-screen portfolio view of the business across functions — what exists, who
(notionally) owns it, how developed it is, and what still needs building or
thinking about. This is the **gap-finder**: a deliberately high-altitude index
that links *down* to the detail.

**Status:** Draft (v1) — 2026-06-15. Pre-alpha snapshot; revisit as functions mature.

## How this fits with our other planning surfaces

| Surface | Altitude | Answers |
|---|---|---|
| **This map** (`BUSINESS_MAP.md`) | Whole business | "What functions exist, how developed is each, where are the gaps?" |
| `ROADMAP.md` | Product strategy | "Where is the *product* going, roughly in what order?" |
| GitHub Issues | Backlog | "What's the next concrete thing? (`idea` = uncommitted)" |
| `docs/curriculum-decisions/` | Decisions | "*Why* is the pedagogy this way, and did it work?" |
| `docs/adr/` | Decisions | "*Why* is the architecture this way?" |

The map does not duplicate these — it **points at them**. When a function's
plan firms up, it lives in its own doc/issues and the map just links to it.

## Owners — the `ai-officer` concept

Several functions are notionally owned by an **AI-operated capability** modelled
on the [CLE charter](CLE_CHARTER.md): a recommend-only, human-accountable
function, not an autonomous officer. The proposals live as `ai-officer`-labelled
issues. **Not every function has an owner yet — that is itself a finding.**

- **CLE** — Chief Learning Engineer (built; see `CLE_CHARTER.md`)
- **[#19](https://github.com/davidmonisweston-pv/language-tool/issues/19)** — Chief Education & Impact Officer
- **[#18](https://github.com/davidmonisweston-pv/language-tool/issues/18)** — CTO report
- **[#17](https://github.com/davidmonisweston-pv/language-tool/issues/17)** — Chief Strategy Officer
- **[#16](https://github.com/davidmonisweston-pv/language-tool/issues/16)** — COO report

## Maturity legend

- 🟢 **Developed** — substantive artefacts exist; actively maintained.
- 🟡 **Developing** — foundations in place; meaningful gaps remain.
- 🔴 **Nascent** — little beyond fragments; needs deliberate attention.

## The map

| Function | Owner | Maturity | What exists today | What needs developing / thinking |
|---|---|---|---|---|
| **Research & Evaluation** | CLE · #19 | 🟢 | `PEDAGOGY.md`, `research/final_report.md`, CLE charter + decision log (0001), #28–31, ROADMAP item 6 | 0002 quality bar (#28); efficacy instrument & metrics (#31); close the predict→observe loop |
| **Engineering** | #18 | 🟢 | `ARCHITECTURE.md`, 14 ADRs, `CLAUDE.md` test discipline, `npm run check`, CI/deploy | Scale/perf plan; **observability** (`instrumentation-client.ts` is a stub); incident response |
| **Legal & Compliance** | *unassigned* (#16 partial) | 🟡 | `docs/legal/*` (privacy, terms, DPA, pilot agreement, disclaimers), `DATA_RETENTION.md`, consent tracking, `runbooks/data-deletion.md`, #5 | **Minors / safeguarding** (learner age?); partner DPA execution; AI-disclaimer & AI-Act review |
| **Finance & Ops** | #16 | 🟡 | `PRICING.md`, cost tracking (`billable-operations`, caps, cost-per-learner), #20, `INFRA.md`, `OPS_VIEWS.md`, `DEPLOYMENT.md` | Unit economics; runway/budget; ops runbooks beyond data-deletion |
| **User Testing** | CLE · #19 · #17 | 🟡 | #8 interview plan, #7 pre-alpha checklist, `PARTNER_PILOT_RUNBOOK.md` | Alpha test plan; recruitment; feedback loop wired to #31 metrics |
| **Security** | #18 (partial) | 🟡 | `SECURITY_NOTES.md`, RLS tests (`tests/rls`), `/security-review`, auth/profile split (ADR-009) | Threat model; pen-test plan; secrets management; dependency scanning |
| **UX** | *unassigned* | 🟡 | Components, i18n (ADR-014), #10 fail-gracefully, #32 visual feedback, #9 partner dashboard | **Ownership gap**; accessibility; onboarding flow; design system |
| **Marketing & Sales** | #17 (partial) | 🔴 | `PRICING.md`, referral codes, partner pilot | GTM / positioning; channels; **WTP validation** (unvalidated, `research/final_report.md` §10); pricing decision |
| **Customer Service** | #16 (partial) | 🔴 | `runbooks/data-deletion.md`, #5 | Support channel; in-app help; SLA; feedback triage |

## What the map surfaces

- **Strongest:** Research & Evaluation and Engineering — most artefacts, active maintenance.
- **Thinnest:** Marketing & Sales and Customer Service — little beyond fragments.
- **No clear owner:** UX and Security (Security partly under #18); Legal sits informally under #16.
- **Pre-alpha priority tension:** the two thinnest functions (Marketing & Sales,
  Customer Service) are exactly the ones a pre-alpha product can reasonably
  defer — *but* WTP validation (Marketing & Sales) gates the core business
  hypothesis and should not wait. Flag, don't bury.

## Per-function notes

**Research & Evaluation.** The most-developed function and the one with explicit
governance (the CLE charter + decision log). The live work is the CLE program:
define the pedagogical quality bar (#28), capture learning-outcome metrics (#31),
and build the human review surface (#30) — together these close the
predict→observe loop the decision log depends on.

**Engineering.** Mature: a documented architecture, 14 ADRs, an enforced
`npm run check` gate, and CI/deploy. The clearest gap is **observability** —
`instrumentation-client.ts` is still a stub, so production behaviour is largely
unmonitored. Scale/perf and incident-response plans are not yet written.

**Legal & Compliance.** Surprisingly complete for the stage (full legal doc set,
retention policy, consent tracking, deletion runbook). The open questions are
substantive rather than missing-paperwork: **whether learners are minors** (and
the safeguarding/consent implications), executing DPAs with pilot partners, and a
review against evolving AI regulation.

**Finance & Ops.** Cost *tracking* is genuinely good (per-operation billing,
caps, cost-per-learner). What's missing is the *model* on top: unit economics,
runway, and a budget — needed before pricing and GTM decisions can be grounded.

**User Testing.** Plans exist (interview plan, pre-alpha checklist, partner
runbook) but no executed testing yet. The dependency to flag: useful alpha
signal needs the #31 metrics capturing data *from day one*, not reconstructed later.

**Security.** Reasonable foundations (RLS tests, a security-review skill, auth
split). Missing the deliberate layer: a threat model, a pen-test plan, secrets
management, and dependency scanning. Partially owned by #18; would benefit from
explicit ownership.

**UX.** Real surface area exists (component set, i18n, in-flight UX issues) but
**no owning function** and no design system, accessibility pass, or deliberate
onboarding flow. The ownership gap is the headline.

**Marketing & Sales.** The thinnest function with the highest-stakes open
question: **willingness-to-pay is unvalidated** (`research/final_report.md` §10
is still an interview plan). Positioning, channels, and a pricing decision all
sit downstream of that validation.

**Customer Service.** Effectively unbuilt beyond the data-deletion path. Defer-able
pre-alpha, but a support channel and feedback-triage route will be needed the
moment real users arrive.

## Maintaining this map

Revisit when a function changes maturity tier, gains an owner, or a major plan
lands. Keep it an **index** — push detail down into the linked docs/issues; if a
cell needs a paragraph, that paragraph belongs in that function's own doc.
