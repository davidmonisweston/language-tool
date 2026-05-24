import { initialState } from "../lib/data";
const itemMap = new Map(initialState.languageItems.map(i => [i.id, i]));
const exMap = new Map(initialState.exercises.map(e => [e.id, e]));

for (const lessonId of ["lesson-b1-professional", "lesson-b1-future", "lesson-b1-ipa"]) {
  const lesson = initialState.lessons.find(l => l.id === lessonId)!;
  console.log("\n=== " + lessonId + " ===");
  console.log("Title: " + lesson.title);
  for (const exId of lesson.exerciseIds.slice(0, 3)) {
    const ex = exMap.get(exId);
    if (!ex) continue;
    console.log("\n  " + ex.stepType + ": " + ex.prompt.slice(0, 80));
    console.log("    pronunciationRef: " + JSON.stringify(ex.pronunciationRef ?? null));
    for (const id of ex.targetItemIds) {
      const item = itemMap.get(id);
      console.log("    - [" + (item?.cefr ?? "MISSING") + "] " + id + (item ? " => \"" + item.text + "\"" : ""));
    }
  }
}
