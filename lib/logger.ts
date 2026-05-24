// Structured JSON logger. Every log line carries at minimum: level, msg, ts.
// Call createLogger({ requestId, userId, ... }) once per request and pass the
// logger down to provider calls so all lines for one request are correlatable.

export type LogContext = {
  requestId?: string;
  userId?: string;
  lessonAttemptId?: string;
  stepAttemptId?: string;
  providerRequestId?: string;
  model?: string;
  promptVersion?: string;
  [key: string]: unknown;
};

export type Logger = {
  info: (msg: string, extra?: Record<string, unknown>) => void;
  warn: (msg: string, extra?: Record<string, unknown>) => void;
  error: (msg: string, extra?: Record<string, unknown>) => void;
};

function logLine(
  level: "info" | "warn" | "error",
  msg: string,
  base: LogContext,
  extra?: Record<string, unknown>
) {
  const line = JSON.stringify({
    level,
    msg,
    ts: new Date().toISOString(),
    ...base,
    ...extra,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/**
 * Create a logger bound to a fixed context (requestId, userId, etc.).
 * Merge extra fields at each call site for per-call data like latencyMs.
 */
export function createLogger(base: LogContext = {}): Logger {
  return {
    info: (msg, extra) => logLine("info", msg, base, extra),
    warn: (msg, extra) => logLine("warn", msg, base, extra),
    error: (msg, extra) => logLine("error", msg, base, extra),
  };
}

/** No-op logger for contexts where observability is not needed (tests, scripts). */
export const noopLogger: Logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
