# 0001: Map our pedagogy & gates onto the L2-Bench competency taxonomy

**Status:** Proposed
**Date:** 2026-06-15
**Stakes:** High-stakes (defines our pedagogical quality bar)
**Human sign-off:** David (and/or NT2/SLA expert) — *required before status = Accepted*
**CLE mode(s) used:** 1 Research + 2 Critic

## Hypothesis

L2-Bench (OUP/OII, arXiv 2603.20088; local copy:
`research/papers/l2-bench-2603.20088v2.pdf`) defines a validated **"learning experience
designer in second language education"** construct: 12 competencies / 31
sub-competencies. If we map our current pedagogy (`docs/PEDAGOGY.md`) and our
automated gates (`scripts/validate-lessons.ts`, the rubric grader, the Haiku sweep)
onto those 12 competencies, we will expose **which competencies have no quality
gate at all** — i.e. where a pedagogically wrong change ships green. That map tells
us where the human eval ritual (`CLE_CHARTER.md` §3 Mode 4) is most urgently needed
and what rubric to use.

This is a deliberately safe first job for the CLE: sourced, decision-linked,
human-checkable, and read-only.

## The L2-Bench competencies (the spec to map against)

| # | Competency | # | Competency |
|---|---|---|---|
| 1 | Course Planning | 7 | Performance Evaluation |
| 2 | Lesson Planning | 8 | Giving Feedback |
| 3 | Activity Planning | 9 | Progress Tracking |
| 4 | Language Presentation | 10 | Emotional Intelligence |
| 5 | Activity Management | 11 | Assessment Creation |
| 6 | Exchange Partner | 12 | Professional Development |

> Caution from the same paper: judging *quality* against these competencies had
> near-zero inter-annotator agreement without calibrated experts. So the map below
> is for **coverage** ("do we even have a gate here?"), not for the agent to score
> its own quality. Quality scoring stays with the human ritual.

## The prompt to run (CLE Mode 1 + 2)

Run this against the repo; paste the result into the table below; then a human signs
off.

```
You are the CLE operating in Mode 1 (research) + Mode 2 (critic), READ-ONLY.
Do not modify files. Cite repo paths as file:line.

Task: Map this product's L2 pedagogy and its automated gates onto the 12 L2-Bench
competencies (listed above). For EACH competency:

1. What we do for it — cite docs/PEDAGOGY.md sections and the relevant code
   (lib/data.ts lesson shapes, lib/logic.ts for sequencer/SRS/scoring,
   content/nl/prompts/grading/* for grading).
2. What AUTOMATED gate, if any, protects it — search scripts/validate-lessons.ts
   rule names, the rubric grader, and .github/workflows/ai-sweep.yml. Name the
   specific rule(s) or say "none".
3. Coverage verdict — one of:
     - STRUCTURAL GATE (a deterministic rule checks the shape/anti-patterns)
     - QUALITY GATE (something actually judges whether it teaches well — expect
       this to be rare/absent)
     - NO GATE (nothing checks it at all)
4. Gap & risk — if NO GATE or only STRUCTURAL, what kind of pedagogically-wrong
   change would ship green here, and how bad is it for a real learner?
5. Priority for the human eval ritual — High / Medium / Low, with one line why.

Rules:
- Coverage, not quality scoring. Do NOT rate how good our pedagogy is; only whether
  a gate exists. Quality judgement is reserved for the human ritual.
- Every "what we do" claim needs a file:line. If you can't find evidence, say
  "not found" rather than assuming.
- End with: the 3 competencies most exposed (NO GATE + high learner impact), and a
  draft rubric (3-5 criteria) the human reviewer could use for the top one.
```

## Results

*(Paste the Mode 1+2 output here, then review.)*

| # | Competency | What we do (file:line) | Automated gate | Coverage | Eval-ritual priority |
|---|---|---|---|---|---|
| 1 | Course Planning | | | | |
| 2 | Lesson Planning | | | | |
| 3 | Activity Planning | | | | |
| 4 | Language Presentation | | | | |
| 5 | Activity Management | | | | |
| 6 | Exchange Partner | | | | |
| 7 | Performance Evaluation | | | | |
| 8 | Giving Feedback | | | | |
| 9 | Progress Tracking | | | | |
| 10 | Emotional Intelligence | | | | |
| 11 | Assessment Creation | | | | |
| 12 | Professional Development | | | | |

## Predicted effect

We expect several competencies — likely **Language Presentation**, **Giving
Feedback**, and **Emotional Intelligence** — to come back **NO GATE** or
STRUCTURAL-only (consistent with L2-Bench, where these scored lowest on criteria
adequacy). The deliverable is a prioritised list of where to point the human eval
ritual first, plus a starter rubric for the top-priority competency.

## Risks / objections considered

- *Self-evaluation trap:* mitigated by scoping this to **coverage**, not quality —
  the agent maps gates, the human judges teaching quality.
- *Taxonomy fit:* L2-Bench targets EFL; we teach Dutch. The competency layer is
  language-agnostic; flag any sub-competency that doesn't transfer.

## Observed effect

*(N/A — this record produces the map; downstream changes it triggers get their own
records and their own predictions to measure against `ROADMAP.md:36`.)*
