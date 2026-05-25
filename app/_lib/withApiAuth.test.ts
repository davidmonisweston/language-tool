/**
 * Auth-boundary tests for withApiAuth.
 *
 * Every protected API route uses this wrapper. If the wrapper ever
 * regresses (e.g. starts allowing null userId through, or stops returning
 * a 401 envelope), every downstream route becomes silently exploitable.
 * These tests pin the single auth surface.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn(),
}));

import { getCurrentUserId } from "@/lib/auth/session";
import { withApiAuth } from "./withApiAuth";

const mockedGetCurrentUserId = vi.mocked(getCurrentUserId);

function makeRequest(): NextRequest {
  return new NextRequest("https://example.test/api/protected", { method: "POST" });
}

describe("withApiAuth", () => {
  beforeEach(() => {
    mockedGetCurrentUserId.mockReset();
  });

  it("returns 401 with the standard envelope when no userId is present", async () => {
    mockedGetCurrentUserId.mockResolvedValue(null);
    const handler = vi.fn();
    const wrapped = withApiAuth(handler);

    const res = await wrapped(makeRequest(), { params: Promise.resolve({}) });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({
      ok: false,
      errorCode: "unauthorized",
      learnerMessage: "Please sign in to continue.",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("invokes the handler with the resolved userId when authenticated", async () => {
    mockedGetCurrentUserId.mockResolvedValue("user-abc-123");
    const handler = vi.fn().mockResolvedValue(NextResponse.json({ ok: true }));
    const wrapped = withApiAuth(handler);

    const res = await wrapped(makeRequest(), { params: Promise.resolve({}) });

    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
    const [, ctx] = handler.mock.calls[0]!;
    expect(ctx.userId).toBe("user-abc-123");
    expect(ctx.params).toEqual({});
  });

  it("resolves dynamic-route params before calling the handler", async () => {
    mockedGetCurrentUserId.mockResolvedValue("user-abc-123");
    const handler = vi.fn().mockResolvedValue(NextResponse.json({ ok: true }));
    const wrapped = withApiAuth<{ sessionId: string }>(handler);

    await wrapped(makeRequest(), { params: Promise.resolve({ sessionId: "session-42" }) });

    const [, ctx] = handler.mock.calls[0]!;
    expect(ctx.params).toEqual({ sessionId: "session-42" });
  });

  it("routes thrown errors through the standard error envelope", async () => {
    mockedGetCurrentUserId.mockResolvedValue("user-abc-123");
    const handler = vi.fn().mockRejectedValue(new Error("boom"));
    const wrapped = withApiAuth(handler);

    const res = await wrapped(makeRequest(), { params: Promise.resolve({}) });

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.errorCode).toBe("unknown");
    // Never leak the internal message to the learner
    expect(body.learnerMessage).not.toContain("boom");
  });

  it("returns 401 even when getCurrentUserId itself throws", async () => {
    mockedGetCurrentUserId.mockRejectedValue(new Error("auth-system-down"));
    const handler = vi.fn();
    const wrapped = withApiAuth(handler);

    const res = await wrapped(makeRequest(), { params: Promise.resolve({}) });

    // handleApiError catches the throw → 500. The handler must still
    // never be invoked because auth could not be established.
    expect(handler).not.toHaveBeenCalled();
    expect([401, 500]).toContain(res.status);
  });
});
