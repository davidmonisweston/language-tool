// lib/caps.ts — the single chokepoint that enforces usage caps before a paid
// operation runs. Every billable capability/route MUST call
// enforceCaps(userId, operation) before spending. The arch-check
// `billable_writes_require_cap` enforces that any function recording billable
// usage also calls enforceCaps; and a meta-test (lib/limits.test.ts) asserts
// CAP_REGISTRY covers every BILLABLE_OPERATIONS member AND that every op outside
// an explicit exempt set carries a cap — so a new paid op can't ship uncapped.

import { getUserDailyUsage } from "@/lib/store";
import { checkUserCap, CapExceededError, CAP_REGISTRY, CAP_DETAILS } from "@/lib/limits";
import type { BillableOperation } from "@/lib/billable-operations";

/**
 * Enforce every cap the operation requires (per CAP_REGISTRY), throwing
 * CapExceededError on the first one exceeded. A no-op for exempt operations
 * (empty cap list, e.g. tts). One getUserDailyUsage read covers all caps.
 */
export async function enforceCaps(userId: string, operation: BillableOperation): Promise<void> {
  const kinds = CAP_REGISTRY[operation];
  if (kinds.length === 0) return;
  const usage = await getUserDailyUsage(userId);
  for (const kind of kinds) {
    const result = checkUserCap(usage, kind);
    if (!result.allowed) {
      const { code, message } = CAP_DETAILS[kind];
      throw new CapExceededError(code, message, result.resetsAt);
    }
  }
}
