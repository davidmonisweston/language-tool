import { matchesTerm, type LanguageItem } from "@/lib/types";

/**
 * The item(s) to name in "How well did you recall …?". With `context` (the
 * step's prompt, answers and the learner's answer), only items the step
 * actually used are named: every step carries all of the lesson's items, so
 * naming them all asked about words the step never practised.
 */
export function recallTarget(targetItemIds: string[], items: LanguageItem[], context?: string): string | null {
  const found = targetItemIds
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is LanguageItem => item !== undefined)
    .filter((item) => context === undefined || matchesTerm(item.text.replace(/[.!?]+$/, ""), context));
  if (found.length === 0) return null;
  if (found.length === 1) return found[0].text;
  // Show all items when there are 2-3; truncate beyond that.
  // Never pick just the first item — exercises share lesson.itemIds so the
  // first item is arbitrary and not necessarily what the exercise tested.
  if (found.length === 2) return `${found[0].text} and ${found[1].text}`;
  if (found.length === 3) return `${found[0].text}, ${found[1].text}, and ${found[2].text}`;
  return null; // "How well did you recall it?" — generic but not misleading
}

/** Mark only inserted letters when the original is otherwise intact.
 * For replacements or reordered words, show the whole correction unchanged. */
export function addedLetters(original: string, correction: string): number[] {
  if (!/^\p{L}+$/u.test(original) || !/^\p{L}+$/u.test(correction)) return [];
  const source = Array.from(original);
  const added: number[] = [];
  let next = 0;
  Array.from(correction).forEach((letter, index) => {
    if (letter === source[next]) next++;
    else added.push(index);
  });
  return next === source.length ? added : [];
}

/** A required term as learners see it: "heeft...gestudeerd" → "heeft … gestudeerd". */
export function displayTerm(term: string): string {
  return term.split("...").map((part) => part.trim()).join(" … ");
}
