/**
 * Shared HTTP client for live register adapters.
 *
 * Register APIs are rate-limited, occasionally slow, and metered. This wrapper
 * gives every adapter the same behaviour:
 *
 *   - a hard timeout, so one stalled upstream cannot hang a research job
 *   - retry with exponential backoff on transient failures ONLY
 *   - `Retry-After` is honoured when the server sends it
 *   - auth headers are redacted from every error and log line
 *
 * It deliberately does NOT retry 4xx other than 429: a 401 will not fix itself,
 * and retrying a metered POST that already succeeded upstream can double-charge.
 */

export interface HttpError extends Error {
  status?: number;
  /** True when a further attempt could plausibly succeed. */
  retryable: boolean;
  /** Response body, truncated. Never contains request headers. */
  detail?: string;
}

const httpError = (message: string, init: Omit<HttpError, keyof Error>): HttpError =>
  Object.assign(new Error(message), init);

/** Status codes worth another attempt. */
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export interface RequestOptions {
  method?: "GET" | "POST";
  headers?: Record<string, string> | undefined;
  body?: unknown;
  /**
   * JSON by default. A `URLSearchParams` body is sent form-encoded instead,
   * which OAuth2 token endpoints require — EUIPO's rejects a JSON body.
   */
  /** Per-attempt timeout. */
  timeoutMs?: number;
  /** Attempts after the first. */
  retries?: number;
  signal?: AbortSignal | undefined;
}

const DEFAULTS = { timeoutMs: 15_000, retries: 2 } as const;

/** Header names whose values must never appear in a log or error. */
const SECRET_HEADERS = new Set([
  "authorization",
  "x-api-key",
  "uspto-api-key",
  // Half of EUIPO's credential. Useless alone, and still not something to log.
  "x-ibm-client-id",
]);

/** Redacts credentials so a thrown error can be logged safely. */
export function redactHeaders(headers: Record<string, string> = {}): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [
      key,
      SECRET_HEADERS.has(key.toLowerCase()) ? "[redacted]" : value,
    ]),
  );
}

/**
 * A URL may legitimately carry a key in a query string on some registers.
 * Strip anything that looks like one before the URL reaches an error message.
 */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (/key|token|secret|password|auth/i.test(key)) parsed.searchParams.set(key, "[redacted]");
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Exponential backoff with jitter, unless the server named a delay. */
function backoffMs(attempt: number, retryAfter: string | null): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 30_000);
    const at = Date.parse(retryAfter);
    if (Number.isFinite(at)) return Math.min(Math.max(at - Date.now(), 0), 30_000);
  }
  const base = Math.min(500 * 2 ** attempt, 8_000);
  return base + Math.floor(Math.random() * 250);
}

/**
 * Performs a JSON request, retrying only transient failures.
 *
 * @throws {HttpError} with `retryable` set, and with credentials redacted.
 */
export function requestJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  return request(url, options, "application/json", (r) => r.json() as Promise<T>);
}

/**
 * The same request, decoded as text.
 *
 * TSDR's prosecution history is served as a PAGE, not as a feed — see
 * § What the file says was asked. It still has to time out, back off and
 * redact exactly as every other live request does, and a second copy of that
 * loop is the defect this codebase has paid for in two logo runners and two
 * saved-record lists. One core, two decoders.
 */
export function requestText(
  url: string,
  options: RequestOptions = {},
  accept = "text/html",
): Promise<string> {
  return request(url, options, accept, (r) => r.text());
}

async function request<T>(
  url: string,
  options: RequestOptions,
  accept: string,
  decode: (response: Response) => Promise<T>,
): Promise<T> {
  const {
    method = "GET",
    headers,
    body,
    timeoutMs,
    retries,
    signal,
  } = {
    ...DEFAULTS,
    ...options,
  };

  const safeUrl = redactUrl(url);
  const aborted = () => httpError(`${method} ${safeUrl} aborted`, { retryable: false });
  let lastError: HttpError | undefined;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    // Checked before every attempt: an `abort` listener never fires for a
    // signal that was already aborted when it was attached.
    if (signal?.aborted) throw aborted();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onOuterAbort = () => controller.abort();
    signal?.addEventListener("abort", onOuterAbort, { once: true });

    let retryDelayMs: number;

    try {
      /*
       * A form body is its own encoding, not a JSON one. `JSON.stringify` on a
       * URLSearchParams yields `{}` — a silently empty request that a token
       * endpoint answers by rejecting the credential, which reads as a bad key
       * rather than a bad body.
       */
      const form = body instanceof URLSearchParams;
      const response = await fetch(url, {
        method,
        headers: {
          accept,
          ...(body === undefined
            ? {}
            : {
                "content-type": form ? "application/x-www-form-urlencoded" : "application/json",
              }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: form ? body.toString() : JSON.stringify(body) }),
        signal: controller.signal,
      });

      if (response.ok) return await decode(response);

      // Body is read for diagnostics only, and truncated.
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      const retryable = RETRYABLE_STATUS.has(response.status);
      lastError = httpError(`${method} ${safeUrl} failed with ${response.status}`, {
        status: response.status,
        retryable,
        detail,
      });

      // A 401 will not fix itself, and retrying a metered POST that already
      // succeeded upstream can double-charge. Give up immediately.
      if (!retryable || attempt === retries) throw lastError;
      retryDelayMs = backoffMs(attempt, response.headers.get("retry-after"));
    } catch (error) {
      if (signal?.aborted) throw aborted();

      // Re-throw anything this function already classified. Without this the
      // catch swallows the deliberate non-retryable throw above and loops.
      if (error === lastError) throw error;

      // Network failure or timeout — transient by nature.
      const timedOut = error instanceof Error && error.name === "AbortError";
      lastError = httpError(
        timedOut
          ? `${method} ${safeUrl} timed out after ${timeoutMs}ms`
          : `${method} ${safeUrl} failed: ${error instanceof Error ? error.message : "network error"}`,
        { retryable: true },
      );
      if (attempt === retries) throw lastError;
      retryDelayMs = backoffMs(attempt, null);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onOuterAbort);
    }

    await sleep(retryDelayMs);
  }

  throw lastError ?? httpError(`${method} ${safeUrl} failed`, { retryable: false });
}
