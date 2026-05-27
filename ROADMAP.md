# Roadmap

> Strategic direction only. Nothing here is committed; priorities shift as the product evolves.
>
> Current architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Learning model: [`docs/PEDAGOGY.md`](docs/PEDAGOGY.md) · Active work items: [GitHub Issues](https://github.com/davidmonisweston-pv/language-tool/issues)

---

## What this is

A hosted Dutch tutor taking post-Duolingo learners from passive A1/A2 recognition to strong A2 production and early B1 competence. The core bet: **productive retrieval, integrated skills, focused feedback, and cumulative spaced review** — mechanics that mainstream apps systematically under-build.

Long-term, the codebase becomes a **curriculum engine**: lessons are structured artifacts derived from CEFR can-do descriptors, produced through a generation-and-review pipeline, and evaluated against learning gain — not engagement metrics.

---

## Curriculum status

| Area | Status |
|---|---|
| Placement + diagnostic | Built |
| A1/A2 lesson content (Intro + A1 + A2) | In progress — 41 lessons across 4 section bands |
| A2–B1 bridge | 3 lessons |
| B1 chapter structure (chapters 1–14) | Defined — vocabulary, sections, prerequisites wired up |
| B1 lesson content | Partial — chapters 1, 2, 4, 8 have lessons; 10 chapters empty |

---

## Strategic priorities

1. **Complete A1/A2 lesson coverage** — close gaps across all section bands; every unit should have at least one full lesson loop
2. **Complete B1 lesson content** — author lessons for the 10 empty chapters; integrate with the A2–B1 bridge
3. **Pronunciation assessment** — Azure Pronunciation Assessment (intelligibility-based, nl-NL; 3-milestone plan in GitHub Issues [#1](https://github.com/davidmonisweston-pv/language-tool/issues/1))
4. **Classroom language genre** — Dutch instructional vocabulary + `classroom_language` lessons ([#2](https://github.com/davidmonisweston-pv/language-tool/issues/2), [#3](https://github.com/davidmonisweston-pv/language-tool/issues/3))
5. **Curriculum engine** — CEFR can-do descriptors as objectives, LLM generation pipeline with QA gates, adversarial review, content versioning
6. **Efficacy measurement** — pre/post calibrated instrument at intake and 3-month intervals; primary OKR is learning gain per active hour, not streaks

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
