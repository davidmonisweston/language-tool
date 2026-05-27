# FSRS Adaptive SRS — Implementation Plan

## Problem

1. Fixed calendar-day intervals don't adapt to study pace (intensive or lapsed)
2. Binary right/wrong grading is too blunt — careless errors tank difficulty; lucky guesses inflate it
3. Reviews aren't visible — only surfaced every 3 completed sessions via `pickNextLesson`

## Solution

Replace the 3-band interval system (`BAND_INTERVALS` / `nextInterval`) with **FSRS-5**, add a 4-point user rating (Again / Hard / Good / Easy), and make reviews always prioritised over new content when due.

---

## FSRS-5 Algorithm

Each item tracks two numbers:
- **Stability (S)** — days until 90% recall probability drops below threshold. *Next interval = S days.*
- **Difficulty (D, 1–10)** — how hard it is to increase S on this item.

**Grades**: `1=Again, 2=Hard, 3=Good, 4=Easy`

**Pre-trained weights (no personalisation needed at this scale):**
```typescript
const FSRS_W = [
  0.4072, 1.1829, 3.1262, 15.4722, // w[0-3]: initial S per grade 1-4
  7.2102, 0.5316,                   // w[4-5]: initial difficulty
  1.0651, 0.0589,                   // w[6-7]: difficulty update
  1.5330, 0.1544, 1.0039,           // w[8-10]: recall stability
  1.9417, 0.1100, 0.2900, 2.2700,   // w[11-14]: lapse stability
  0.2500, 0.4100,                   // w[15-16]: mean reversion + hard penalty
];
```

**Pure functions to implement** (all exported, all unit-testable):
```typescript
initialStability(G: FSRSGrade): number  =>  FSRS_W[G - 1]

initialDifficulty(G: FSRSGrade): number
  =>  clamp(FSRS_W[4] - exp(FSRS_W[5] * (G - 1)) + 1, 1, 10)

retrievability(t: number, S: number): number
  =>  Math.pow(0.9, t / S)

stabilityAfterRecall(S, D, R, G: FSRSGrade): number
  hardPenalty = G === 2 ? FSRS_W[16] : 1   // ~0.93 for Hard
  easyBonus   = G === 4 ? FSRS_W[15] : 1   // ~1.25 for Easy (confirm against FSRS-5 source)
  growth = exp(FSRS_W[8]) * (11-D) * S^(-FSRS_W[9]) * (exp(FSRS_W[10]*(1-R)) - 1) + 1
  =>  max(S * growth * hardPenalty * easyBonus, S + 0.1)

stabilityAfterLapse(S, D, R): number
  =>  max(FSRS_W[11] * D^(-FSRS_W[12]) * ((S+1)^FSRS_W[13] - 1) * exp(FSRS_W[14]*(1-R)), 0.1)

updateDifficulty(D, G: FSRSGrade): number
  delta = -FSRS_W[6] * (G - 3)
  =>  clamp(D + delta + FSRS_W[7] * (FSRS_W[4] - D + delta), 1, 10)

nextFSRSInterval(S): number  =>  clamp(Math.round(S), 1, 365)
```

**Auto-grade mapping** (when user doesn't override):
| Automated result | Grade |
|---|---|
| `communicativeSuccess && score ≥ 0.9` | Good (3) |
| `communicativeSuccess && score ≥ 0.7` | Hard (2) |
| `!communicativeSuccess` | Again (1) |
| Easy only via explicit user rating | — |

---

## Files to Change

### `lib/types.ts`
Add to `ReviewSchedule`:
```typescript
stability: number;   // FSRS S — days to 90% retention
difficulty: number;  // FSRS D — 1 (easy) to 10 (hard)
```
Keep existing `consecutiveSuccesses`, `lapsesCount`, `intervalDays` for migration compatibility.

**New type:**
```typescript
export type FSRSGrade = 1 | 2 | 3 | 4;
```

### `lib/logic.ts`

**Add**: All pure FSRS functions above (new section `// FSRS-5`).

**Remove**: `BAND_INTERVALS`, `reviewBand` (keep a thin `reviewStatusLabel(S)` for UI labels), `nextInterval`.

**Change**: `updateReviewForItem(state, itemId, grade: FSRSGrade)`  
- First exposure: set `stability = initialStability(grade)`, `difficulty = initialDifficulty(grade)`  
- Subsequent: compute R at review time, then update S and D via the appropriate equations  
- Migration guard: if existing entry has no `stability`, derive it: `stability = max(1, intervalDays)`, `difficulty = clamp(5 + lapsesCount * 0.5, 1, 10)`

**Move SRS update out of `submitLessonAttempt`** (currently lines ~1278/1280) — remove the `updateReviewForItem` calls there. Instead:

**Change `advanceLesson`**: accept `grade?: FSRSGrade`. When advancing past a completed exercise, call `updateReviewForItem` for each `targetItemId` using the supplied grade (or auto-grade if none).

**Change `pickNextLesson`**:  
Replace `completedSessions % 3 === 2` with: if any items are `failed` or `dueAt <= now`, return a review lesson. Reviews always beat new content when due.

**Status labels** (replace band names):
```typescript
function reviewStatusLabel(S: number): string {
  if (S < 5)   return "learning";
  if (S < 21)  return "reviewing";
  if (S < 90)  return "consolidating";
  return "stable";
}
```

### `app/api/lessons/[sessionId]/advance/route.ts`
Accept `{ grade?: 1|2|3|4 }` in request body. Pass to `advanceLesson`.

### `app/api/reviews/[itemId]/attempt/route.ts`
Accept `{ inputText: string, grade?: 1|2|3|4 }`. Pass grade to `updateReviewForItem` (default: auto-grade from match result).

### `components/lesson-player.tsx`
After automated feedback is shown, add a compact rating row **before** the Continue button:

```
How did that feel?
[ Again ]  [ Hard ]  [ Good ✓ ]  [ Easy ]
```
- Auto-grade pre-selected based on correctness/score
- User can click to override
- Selected grade stored in component state (`userGrade`)
- Passed in advance API call: `fetch('.../advance', { body: { grade: userGrade } })`
- Short tooltip on each: "Hard = I know it but struggled or made a careless error"
- Skip for `tap_sound_match` and `matching` (deterministic, no ambiguity)

### `components/review-queue.tsx`
Show rating buttons above the submit button. Default: Good if answer matches, Again if not. User adjusts before submitting. Include `grade` in POST body.

### `app/dashboard/page.tsx`
In the due-review banner, show item names rather than just count:
```
"omdat, hoewel due for review — 2 items"
```
(Fetch top 3 due item texts from `getReviewsQueue` or pass through `computeDashboard`.)

---

## Tests

### New: `lib/fsrs.test.ts`
Test each pure function:
- `initialStability(1)` → `FSRS_W[0]` (≈0.41), `initialStability(4)` → `FSRS_W[3]` (≈15.47)
- `initialDifficulty`: grade 4 → lower D than grade 1; result clamped [1,10]
- `retrievability(S, S)` → exactly `0.9`; `retrievability(0, S)` → `1.0`
- `stabilityAfterRecall`: Hard < Good < Easy; high D < low D; S always grows
- `stabilityAfterLapse`: result < input S; higher R at lapse time → less S loss
- `updateDifficulty`: Again/Hard increases D; Easy decreases D; mean reversion active
- `nextFSRSInterval`: rounds, min 1, max 365

### Update: `lib/logic.test.ts`
- `updateReviewForItem` with grade: first exposure grade 4 (Easy) → much higher S than grade 1 (Again)
- Subsequent recall: S grows; subsequent lapse: S shrinks
- Migration path: existing review without `stability` → derived values applied correctly
- Auto-grade mapping: score 0.95 → 3, score 0.75 → 2, failed → 1

---

## Verification

1. `npm run check` — all 188+ tests pass
2. Submit a lesson answer → rating row appears with auto-grade highlighted → change to "Easy" → Continue → `data/app-state.json` shows larger `stability` than "Good" would give
3. Submit wrong answer → "Again" pre-selected → change to "Hard" (careless typo) → `stability` reflects Hard not Again
4. With due reviews in queue → new lesson start routes to review session (not new content)
5. Review queue: submit correct answer, change from Good → Easy, confirm → `dueAt` is ~25% further out

---

## Key call sites for `updateReviewForItem` (currently all pass boolean)

- `lib/logic.ts:1278` — exercise success path in `submitLessonAttempt` → **move to `advanceLesson`**
- `lib/logic.ts:1280` — exercise failure path in `submitLessonAttempt` → **move to `advanceLesson`**
- `lib/logic.ts:1316` — lesson completion in `computeAdvance` → keep here, use auto-grade
- `lib/logic.ts:1379` — `submitReviewAttempt` → change to accept grade from request body
