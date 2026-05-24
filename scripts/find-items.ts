import { initialState } from "../lib/data";
const noticing = initialState.exercises.filter(e => e.stepType === "noticing").slice(0, 4);
console.log("=== NOTICING samples ===");
for (const e of noticing) {
  console.log(`\nID: ${e.id}`);
  console.log(`Prompt: ${e.prompt}`);
  console.log(`scoringMode: ${e.scoringMode}`);
  console.log(`expectedOutputs: ${JSON.stringify(e.expectedOutputs)}`);
}
