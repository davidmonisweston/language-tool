import { describe, it, expect, vi, beforeEach } from "vitest";

// "Delete my account" must actually ERASE data, not just file a request (the
// audit finding). eraseUserAccount writes a surviving audit record, purges the
// user's stored audio, then hard-deletes the auth user (which cascades through
// profiles to every learner table).

const { insertMock, removeMock, deleteUserMock, attempts } = vi.hoisted(() => ({
  insertMock: vi.fn().mockResolvedValue({ error: null }),
  removeMock: vi.fn().mockResolvedValue({ error: null }),
  deleteUserMock: vi.fn().mockResolvedValue({ error: null }),
  attempts: { rows: [] as { audio_storage_path: string | null }[] },
}));

vi.mock("@/lib/supabase", () => ({
  serviceClient: () => ({
    from: () => ({
      insert: insertMock,
      select: () => ({ eq: () => ({ not: () => Promise.resolve({ data: attempts.rows }) }) }),
    }),
    storage: { from: () => ({ remove: removeMock }) },
    auth: { admin: { deleteUser: deleteUserMock } },
  }),
}));

import { eraseUserAccount } from "@/lib/auth/deletion";

describe("eraseUserAccount", () => {
  beforeEach(() => {
    insertMock.mockClear().mockResolvedValue({ error: null });
    removeMock.mockClear().mockResolvedValue({ error: null });
    deleteUserMock.mockClear().mockResolvedValue({ error: null });
    attempts.rows = [];
  });

  it("audit-logs, purges only non-null audio paths, then hard-deletes the auth user", async () => {
    attempts.rows = [{ audio_storage_path: "user-1/a.webm" }, { audio_storage_path: null }];
    await eraseUserAccount("user-1");
    expect(insertMock).toHaveBeenCalledTimes(1); // audit record
    expect(removeMock).toHaveBeenCalledWith(["user-1/a.webm"]);
    expect(deleteUserMock).toHaveBeenCalledWith("user-1");
  });

  it("skips the storage call when the user has no audio", async () => {
    attempts.rows = [];
    await eraseUserAccount("user-1");
    expect(removeMock).not.toHaveBeenCalled();
    expect(deleteUserMock).toHaveBeenCalledWith("user-1");
  });

  it("throws (fail-loud) if the auth delete fails — no silent partial erase", async () => {
    deleteUserMock.mockResolvedValueOnce({ error: { message: "boom" } });
    await expect(eraseUserAccount("user-1")).rejects.toThrow(/Failed to erase account/);
  });
});
