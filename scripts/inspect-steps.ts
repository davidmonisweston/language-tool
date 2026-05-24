import { initialState } from "../lib/data";
const compTask = initialState.exercises.filter(e => e.stepType === "comprehension_task").slice(0, 4);
const focusForm = initialState.exercises.filter(e => e.stepType === "focus_on_form").slice(0, 4);
console.log("=== COMPREHENSION_TASK ===");
for (const e of compTask) {
  console.log(`\nID: ${e.id}`);
  console.log(`Prompt: ${e.prompt}`);
  console.log(`scoringMode: ${e.scoringMode}`);
  console.log(`expectedOutputs: ${JSON.stringify(e.expectedOutputs)}`);
}
console.log("\n=== FOCUS_ON_FORM ===");
for (const e of focusForm) {
  console.log(`\nID: ${e.id}`);
  console.log(`Prompt: ${e.prompt}`);
  console.log(`scoringMode: ${e.scoringMode}`);
  console.log(`expectedOutputs: ${JSON.stringify(e.expectedOutputs)}`);
}
