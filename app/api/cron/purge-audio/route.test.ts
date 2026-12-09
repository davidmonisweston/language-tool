import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/supabase", () => ({
  serviceClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        lt: () => ({
          not: async () => ({ data: [], error: null }),
        }),
      }),
    }),
  })),
}));

import { GET } from "./route";

describe("GET /api/cron/purge-audio — CRON_SECRET guard", () => {
  const originalSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    delete process.env.CRON_SECRET;
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalSecret;
    }
  });

  it("rejects Bearer undefined when CRON_SECRET is unset", async () => {
    const req = new NextRequest("http://localhost:3000/api/cron/purge-audio", {
      headers: { authorization: "Bearer undefined" },
    });
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("rejects empty Bearer token when CRON_SECRET is empty", async () => {
    process.env.CRON_SECRET = "";
    const req = new NextRequest("http://localhost:3000/api/cron/purge-audio", {
      headers: { authorization: "Bearer " },
    });
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("rejects wrong secret when CRON_SECRET is set", async () => {
    process.env.CRON_SECRET = "super-secret-value";
    const req = new NextRequest("http://localhost:3000/api/cron/purge-audio", {
      headers: { authorization: "Bearer wrong-value" },
    });
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("allows request with matching CRON_SECRET", async () => {
    process.env.CRON_SECRET = "super-secret-value";
    const req = new NextRequest("http://localhost:3000/api/cron/purge-audio", {
      headers: { authorization: "Bearer super-secret-value" },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
  });
});
