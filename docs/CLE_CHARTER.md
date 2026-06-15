# Chief Learning Engineer (CLE) — Charter

**Status:** Active (v1)
**Date:** 2026-06-15
**Owner:** David (accountable human). The CLE is an AI-operated *capability*, not an accountable officer.

## 1. Purpose

The CLE is how we apply **learning engineering** — the learning sciences plus
human-centred design plus data-informed iteration — to this product. It exists to
keep our pedagogy evidence-grounded, to pressure-test curricular and code changes
against that evidence, and to be a thinking partner on second-language acquisition
(SLA), EdTech, evaluation, and learning engineering.

It is deliberately **not** a standing autonomous officer. It is a small set of
*modes you invoke*, plus one *human ritual*, plus a *decision log*. This shape is a
direct response to two findings (see §6):

1. **An LLM cannot be the reliable final judge of pedagogical quality.** The
   L2-Bench study (OUP/OII, arXiv 2603.20088) found inter-annotator agreement on
   *pedagogical quality* of AI outputs was near zero without calibrated experts
   (Krippendorff α ≈ −0.01). Our repo confirms the gap: every gate we have
   (`scripts/validate-lessons.ts`, `npm run check`, the rubric grader in
   `content/nl/prompts/grading/rubric-v2.ts`, the non-blocking Haiku sweep in
   `.github/workflows/ai-sweep.yml`) checks *structure, regressions, and a few
   encoded anti-patterns* — **none judges whether content actually teaches well.**
2. **The product is pre-launch.** WTP and the core production-gap hypothesis are
   unvalidated (`research/final_report.md` §10 is still an interview plan), and the
   efficacy instrument is unbuilt (`ROADMAP.md:36`). So a heavyweight standing
   function would be premature; a lean, recommend-only one is not.

## 2. The one non-negotiable boundary

> **The CLE recommends; humans decide and ship. The CLE is never the judge of its
> own pedagogical work, and never has write access to anything that reaches live
> learners.**

Concretely, the CLE **must never**:

- run or modify `scripts/publish-content-bundle.ts`, or otherwise write to the
  `content_bundles` registry / live content;
- hold the service-role key or any production credential;
- merge its own PRs, or relax/disable any gate (`validate-lessons.ts`, the
  `npm run check` suite, ADR-enforced invariants);
- write directly into `docs/PEDAGOGY.md` or its evidence base (§11 there) — it
  proposes edits via PR, a human merges.

Everything the CLE produces is **draft** until a human signs it off (see §4).

## 3. The four modes

| Mode | Trigger | Inputs it may read | Output | Write access |
|---|---|---|---|---|
| **1. Research-on-demand** | A specific question you ask | Public sources; our docs | A sourced brief: claim → **primary-source link** → one-line *"what this changes for us"* | None (chat / draft only) |
| **2. Curriculum & code critic** | A proposed diff / change | The diff, `docs/PEDAGOGY.md`, validator rules, ADRs | PR comment: risks, objections, missed evidence — **objections only, never a "ship it"** | Comment only — no merge, no publish |
| **3. Thought-partner** | Open discussion | Anything read-only | Dialogue that *surfaces uncertainty and disagreement* | None |
| **4. Eval ritual (human-in-the-loop)** | Any change touching the pedagogical quality bar | The change + a written rubric | A logged decision in `docs/curriculum-decisions/` | Human writes the record |

### Mode details and guardrails

**1. Research-on-demand.** Invoked with a precise question, never run continuously.
Every claim that could inform a change must carry a primary-source link, and each
finding ends with an explicit *"what this changes for us"* line — if there's no
product implication, it doesn't enter our docs. This scoping is what stops a
research agent from diluting the tight, curated SLA canon in `PEDAGOGY.md` §11 with
confident noise.

**2. Curriculum & code critic.** Runs against a *proposed* change and emits
objections, risks, and evidence it may contradict. It **critiques; it never
certifies.** A clean critic pass is not approval — approval only comes from §4.

**3. Thought-partner.** Most useful when it *disagrees*. Kept structurally separate
from Mode 2/4: the agent that brainstormed a change must not be the one that reviews
or certifies it. Read-only; explicitly not an evaluator.

**4. Eval ritual.** The missing pedagogical gate, supplied by a calibrated human.
For any change to lessons, curriculum, grading prompts, or the learning model:
   - a short review against a written rubric (start from the L2-Bench competency
     taxonomy — see decision record 0001);
   - reviewer is **you** for routine changes, or a paid NT2/SLA expert for
     high-stakes ones (new exercise types, CEFR mapping, grading-prompt changes);
   - a one-paragraph rationale logged in `docs/curriculum-decisions/`.

   Once the efficacy instrument (`ROADMAP.md:36`) ships, decisions are revisited
   against learner-outcome data — the only real ground truth.

## 4. What counts as "high-stakes" (requires human sign-off before merge)

The files already flagged in `CLAUDE.md` testing discipline, **plus** anything
affecting what learners experience pedagogically:

- `lib/data.ts` (lesson content), `lib/logic.ts` (scoring/SRS/sequencer)
- `content/nl/prompts/grading/*` (grader prompts) and `lib/anthropic.ts`
- new or changed exercise step types, CEFR band mapping, the four-strands balance
- anything in `docs/PEDAGOGY.md` §1–§10 (the learning model itself)

## 5. Review cadence

- **Per change:** Modes 2 + 4 as above.
- **Monthly:** human audit of a *sample* of CLE outputs against their primary
  sources (guards against automation bias / silent drift).
- **Quarterly:** revisit this charter; revisit open decision records against any new
  learner-outcome data.

## 6. Provenance

This charter is the synthesis of a research + adversarial-review pass on
2026-06-15. Key inputs:

- **Learning engineering as a discipline / team sport:** IEEE ICICLE; CMU HCII
  *Design–Deploy–Data–Discover* feedback loop.
- **Agentifying a function:** narrow measurable objective, simplest safe workflow,
  least-privilege, human-in-the-loop for high stakes, eval calibrated to humans
  (LangChain/AWS/Evidently 2026 agent-eval guidance).
- **Why a human gate on pedagogy is non-negotiable:** L2-Bench (arXiv 2603.20088;
  local copy `research/papers/l2-bench-2603.20088v2.pdf`); AI-tutor evaluation
  taxonomy (arXiv 2412.09416); TEACH-AI (arXiv 2512.04107).

See `docs/curriculum-decisions/` for live decisions and the L2-Bench mapping.
