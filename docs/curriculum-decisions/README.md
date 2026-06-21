# Curriculum decisions log

A running record of pedagogical and curricular decisions — the **human ground-truth
layer** that the CLE (see `docs/CLE_CHARTER.md`) cannot supply itself.

Each record captures one decision: the hypothesis, the change, the evidence, the
*predicted* effect, the human sign-off, and — once we can measure it — the *observed*
effect. This is how we operationalise the learning-engineering loop
(Design → Deploy → **Data** → Discover): a decision isn't "done" when it ships, it's
done when we've checked whether it did what we predicted.

## Why this exists

The CLE can draft, critique, and research, but it provably cannot reliably judge
whether a change is *pedagogically good* (L2-Bench: near-zero expert agreement on
that judgement without calibration; our own gates check structure, not teaching
quality). This log forces every pedagogical change through a calibrated **human**
gate and a falsifiable prediction, so we never ship on fluent-but-unchecked LLM
confidence.

## How to use it

1. Copy `TEMPLATE.md` to `NNNN-short-slug.md` (zero-padded, next number).
2. Fill in everything except the **Observed effect** section.
3. Get the human sign-off appropriate to stakes (see `CLE_CHARTER.md` §4):
   - routine change → David;
   - high-stakes (new exercise types, CEFR mapping, grading-prompt changes) → a
     calibrated NT2/SLA expert.
4. Set status to **Accepted** and merge the change.
5. When the efficacy instrument (`ROADMAP.md:36`) yields data, return and fill in
   **Observed effect**; flip status to **Validated** or **Reverted**.

## Statuses

| Status | Meaning |
|---|---|
| **Proposed** | Drafted, awaiting human sign-off |
| **Accepted** | Signed off and shipped; prediction not yet measured |
| **Validated** | Observed effect matched the prediction |
| **Reverted** | Observed effect did not hold; change rolled back or revised |
| **Superseded** | Replaced by a later record (link it) |

## Index

| # | Title | Status | Date |
|---|---|---|---|
| [0001](0001-l2bench-competency-mapping.md) | Map our pedagogy & gates onto the L2-Bench competency taxonomy | Proposed | 2026-06-15 |
| [0002](0002-ontology-lessons-from-oak.md) | Strengthen the curriculum/progression ontology — lessons from Oak National | Proposed | 2026-06-21 |
