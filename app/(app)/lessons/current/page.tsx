import { redirect } from "next/navigation";

// Starting/resuming a lesson is a command, not a render. It now runs via
// StartLessonButton → POST /api/lessons/start → /lessons/<sessionId> (a stable,
// idempotent URL). This route used to run the start-lesson orchestration during
// render, which mutated state on every GET/refresh and caused sessions to be
// recreated at step 0. Kept only as a friendly redirect for old links/bookmarks.
export default async function CurrentLessonRedirect() {
  redirect("/dashboard");
}
