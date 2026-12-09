# Roadmap

> Strategic direction only. Nothing here is committed; priorities shift as the product evolves.
>
> Current architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Learning model: [`docs/PEDAGOGY.md`](docs/PEDAGOGY.md) · Active work items: [GitHub Issues](https://github.com/davidmonisweston/language-tool/issues)

---

## What this is

A hosted Dutch tutor taking post-Duolingo learners from passive A1/A2 recognition to strong A2 production and early B1 competence. The core bet: **productive retrieval, integrated skills, focused feedback, and cumulative spaced review** — mechanics that mainstream apps systematically under-build.

Long-term, the codebase becomes a **curriculum engine**: lessons are structured artifacts derived from CEFR can-do descriptors, produced through a generation-and-review pipeline, and evaluated against learning gain — not engagement metrics.

---

## Curriculum status

| Area | Status |
|---|---|
| Placement + diagnostic | Built (3-task placement across Intro / A1 / A2 / B1 Bridge) |
| Intro + A1/A2 lesson content | 14 lessons across 4 section bands |
| A2–B1 bridge | 3 lessons |
| B1 chapters (1–14) | All 14 chapters populated (24 lessons total; chapters 3, 5–7, and 9–14 currently have 1 lesson each) |
| Practice Room scenarios | 3 interactive scenarios (`borrel`, `huisarts`, `familie_diner`) |
| Totals | 19 course sections, 41 lessons, 417 exercises, 47 SRS items + 26 scenario chunks |

---

## Strategic priorities

1. **Deepen B1 & listening coverage** — expand the 1-lesson B1 chapters and add real-world listening scenarios (currently the lightest skill across the 417 exercises)
2. **Triage AI sense-check backlog** — work through the Intro/A1/A2 findings in [`docs/reports/ai-sense-check-2026-06-14.md`](docs/reports/ai-sense-check-2026-06-14.md)
3. **Pronunciation assessment** — Azure Pronunciation Assessment (intelligibility-based, nl-NL; 3-milestone plan in GitHub Issues [#1](https://github.com/davidmonisweston/language-tool/issues/1))
4. **Classroom language genre** — Dutch instructional vocabulary + `classroom_language` lessons ([#2](https://github.com/davidmonisweston/language-tool/issues/2), [#3](https://github.com/davidmonisweston/language-tool/issues/3))
5. **Curriculum engine** — CEFR can-do descriptors as objectives, LLM generation pipeline with QA gates, adversarial review, content versioning
6. **Efficacy measurement** — pre/post calibrated instrument at intake and 3-month intervals; primary OKR is learning gain per active hour, not streaks

---

## Ideas — not yet scheduled

Captured, not committed. These arrived as loose notes and are parked here until they
either earn a strategic priority above or a GitHub issue.

**Learning engineering assessment tooling.** Build out the instrumentation needed to
evaluate impact properly, rather than inferring it from usage. This is the tooling
underneath priority 6 — efficacy measurement names the *instrument* (pre/post calibrated,
at intake and 3-month intervals); this is the harness around it.

**Show the skill being strengthened, not just the answer being marked.** After each
exercise is marked, visually surface which skills it moved — one sketch was challenges
rendered as post-it notes the learner can watch accumulate. The pull is making cumulative
spaced review legible to the learner, which is exactly the mechanic mainstream apps hide
behind streaks and XP. Guardrail: this has to show learning gain, not become another
engagement surface (see the last design principle below).

**A/B testing for efficacy, two flavours.**
- Mini RCT-style tests of whether a change actually teaches better.
- Mechanical Turk comparisons — different lesson sequences against each other, and the
  tool against ordinary learning.

The second is the one that answers "does this beat the alternative", which no amount of
internal metrics can. Both feed priority 6.

**Business function map.** A planning exercise rather than a product one: map what needs
developing across research & evaluation, marketing & sales, finance & ops, legal &
compliance, engineering, UX, user testing, security, and customer service — to find the
gaps and rank them. Most of this roadmap is curriculum and engineering; this is the
deliberate look at everything that is neither.

---

## Curriculum engine design principles

When content authoring shifts from hand-written to generated, these are the non-negotiable rules (evidence-grounded, see [`docs/PEDAGOGY.md`](docs/PEDAGOGY.md)):

- Objectives are CEFR can-do descriptors, not topics or grammar items
- Productive retrieval is the default; MCQ is the exception (max 40% of exercises)
- Pushed output is required in every lesson
- Feedback is prompt-first: hint → retry → model → explain; never "wrong, try again"
- Four strands time-budgeted: meaning-focused input/output, language-focused learning, fluency development
- Pronunciation scoring is intelligibility-based, not native-similarity
- LLM-generated content is provisional until it passes automated + human QA gates
- Engagement metrics (streaks, XP) are guardrails, not targets
