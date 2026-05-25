// Shared HTTP helper for outbound calls to AI/audio providers.
//
// Every provider adapter MUST go through `fetchWithTimeout` rather than
// calling `fetch` directly. A hanging external API call would otherwise
// occupy a serverless function slot until the platform timeout (typically
// 30s), starving other requests. The default 15s ceiling keeps a slow
// upstream from cascading into a site-wide outage.

const DEFAULT_TIMEOUT_MS = 15_000;

export type FetchWithTimeoutInit = RequestInit & {
  /** Override the 15s default. Use sparingly — only when the upstream is
   *  legitimately slow (e.g. long-form generation). */
  timeoutMs?: number;
};

export async function fetchWithTimeout(
  input: string | URL,
  init: FetchWithTimeoutInit = {}
): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } = init;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
  return fetch(input, { ...rest, signal: combined });
}
