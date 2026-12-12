import { expect, it, vi } from "vitest";
import { signInWithEmail } from "./actions";

const signInWithOtp = vi.fn();
vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signInWithOtp } }),
}));

it.each([
  [0, "unavailable"],
  [503, "unavailable"],
  [429, "rateLimited"],
  [400, "sendFailed"],
])("retains the address and classifies an OTP failure with status %i", async (status, error) => {
  const form = new FormData();
  form.set("email", " learner@example.com ");
  signInWithOtp.mockResolvedValueOnce({ error: { status, message: "test" } });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await signInWithEmail({}, form)).toEqual({ email: "learner@example.com", error });
  } finally {
    log.mockRestore();
  }
});
