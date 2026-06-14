import { describe, it, expect, vi, beforeEach } from "vitest";

// Cross-tenant isolation: /admin is a GLOBAL stats dashboard (every org's
// learners, costs, cohorts), so admin access must be PLATFORM-STAFF only. An
// organisation owner/admin — present in organisation_memberships but NOT in
// platform_admins — must be denied. This is the exact gap that let any partner
// admin read every other org's learner PII.

const { result } = vi.hoisted(() => ({ result: { data: [] as unknown[] } }));
vi.mock("@/lib/supabase", () => ({
  serviceClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ limit: () => Promise.resolve(result) }),
      }),
    }),
  }),
}));

import { checkIsAdmin } from "@/lib/admin/stats";

describe("checkIsAdmin — platform-staff only", () => {
  beforeEach(() => {
    result.data = [];
  });

  it("denies a user not in platform_admins (e.g. an organisation owner/admin)", async () => {
    result.data = [];
    expect(await checkIsAdmin("org-owner-user")).toBe(false);
  });

  it("grants only a user present in platform_admins", async () => {
    result.data = [{ user_id: "staff-user" }];
    expect(await checkIsAdmin("staff-user")).toBe(true);
  });
});
