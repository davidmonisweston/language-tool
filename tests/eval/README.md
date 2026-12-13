# Grader evaluation

How accurate is the AI that marks learners' writing? This folder holds a
fixed set of learner answers, independent verdicts on them, and the app's
grades, so a prompt or model change can be measured rather than guessed.

## Method

1. **Cases** (`cases.json`): 100 answers to 25 real writing tasks, A1 to B1.
   Each task has a correct answer, a correct answer phrased differently from
   the lesson's example, an answer with the error the lesson practises, and
   a near miss or several errors.
2. **Judges** (`judgements/`): three models from different providers mark
   every case independently: Claude Opus, Gemini and GPT, run from their own
   command-line tools with the same instructions
   (`npx tsx scripts/eval/judge.ts`).
3. **Labels** (`labels.json`): where all three judges agree, that is the
   reference verdict. Where they disagree, the case goes to a fluent Dutch
   speaker (`review-queue.md`) instead of being settled by a vote.
4. **Grades** (`grades/`): the app's own grader marks the same cases, as a
   learner would get them (`npx tsx --env-file=.env.local scripts/eval/grade.ts [grading|feedback]`).
5. **Comparison**: `npx tsx scripts/eval/compare.ts` reports, for each
   grader, how many wrong answers it passed and right answers it failed.

The judges are models too, so agreement among them is a filter, not ground
truth: unanimous cases are a strong reference, and the split ones are where a
human is worth asking.

## Results (13 December 2026, rubric prompt v6)

The judges agreed on 78 of the 100 cases. Claude agreed with the majority on
99, Gemini on 96 and GPT on 83: GPT was the strict outlier (it wanted, for
example, two separate sentences where a task asked for two). The other 22 are
in `review-queue.md`.

On the 78 agreed cases:

| Grader | Right | Passed a wrong answer | Failed a right answer | Cost per grade |
|---|---|---|---|---|
| Haiku (current) | 63 (81%) | 9 | 6 | £0.0004 |
| Sonnet | 74 (95%) | 2 | 2 | £0.010 |

- Haiku misses verb-final word order in subordinate clauses ("omdat de
  journalist noemt zijn bronnen") and sometimes names a mistake but still
  scores the answer as a pass. It also fails correct answers for content the
  task didn't ask for.
- The rule that passes a grammar fail with no named mistake fired 0 times in
  200 grades, so this set gives no evidence either way on it.
- A prompt version that derived the pass from per-correction "required" flags
  (tried and not kept) did worse on both models: Haiku left the corrections
  list empty while describing mistakes in its hint, and Sonnet counted
  sentences more strictly than the judges.
