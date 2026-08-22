/**
 * Server-only credential access.
 *
 * This module is the single place a live-source secret is read. It is named
 * `.server.ts` so the bundler keeps it out of the client graph, and it never
 * exports a secret value — only the headers built from one, plus a boolean
 * capability report that is safe to send to the browser.
 *
 * Why this matters here specifically: DataForSEO authenticates with HTTP Basic,
 * so its credential IS the account, on a metered plan. A credential that
 * reaches the client bundle is readable by every visitor. Nothing in this file
 * may be imported from a component.
 */

/** Reads an env var from whichever runtime this is executing under. */
function env(name: string): string | undefined {
  // Node / nitro. `process` is absent in some edge runtimes, hence the guard.
  const fromProcess =
    typeof process !== "undefined"
      ? (process.env as Record<string, string | undefined>)[name]
      : undefined;
  if (fromProcess && fromProcess.trim()) return fromProcess.trim();

  // Vite's define-time env, for `vite dev`. Server-only keys are not prefixed
  // VITE_, so they never appear in a client build.
  const fromImportMeta = (import.meta.env as Record<string, string | undefined>)[name];
  if (fromImportMeta && fromImportMeta.trim()) return fromImportMeta.trim();

  return undefined;
}

/** Which live sources have usable credentials configured. */
export interface SourceCapabilities {
  /** USPTO patent application search + patent assignments. */
  usptoPatents: boolean;
  /** USPTO TSDR trademark status, retrievable BY NUMBER only. */
  usptoTrademarkStatus: boolean;
  /** DataForSEO entity resolution. Carries no IP data. */
  entityResolution: boolean;
  /**
   * Trademark discovery through a third-party USPTO index. True even with no
   * key, because the index answers on an open tier — a key raises its limits.
   */
  trademarkIndex: boolean;
  /**
   * Whether that index is running on a key rather than the open tier. Reported
   * because the difference is visible in the results: the open tier caps a page
   * at 10 records and the month at 1,000 requests, so a large portfolio is
   * retrieved less completely. A capped retrieval is a coverage gap, and
   * coverage gaps are stated rather than absorbed.
   */
  trademarkIndexKeyed: boolean;
  /**
   * Reading an uploaded logo with a vision model.
   *
   * The one capability here that sends USER CONTENT to a third party rather
   * than fetching public records, which is why the upload flow asks before it
   * runs rather than treating this boolean as permission.
   */
  logoVision: boolean;
}

export function capabilities(): SourceCapabilities {
  return {
    usptoPatents: !!env("USPTO_ODP_API_KEY"),
    usptoTrademarkStatus: !!env("USPTO_TSDR_API_KEY"),
    entityResolution: !!env("DATAFORSEO_LOGIN") && !!env("DATAFORSEO_PASSWORD"),
    trademarkIndex: true,
    trademarkIndexKeyed: !!env("MARKBASE_API_KEY"),
    logoVision: !!env("ANTHROPIC_API_KEY"),
  };
}

/**
 * True when ANY live source is configured.
 *
 * Note this is not the same as "the profile you are looking at is live" — a
 * profile is live only if the records in it came from a live adapter. See
 * `IpProfile.isDemo`.
 */
export const hasAnyLiveSource = (): boolean => Object.values(capabilities()).some(Boolean);

/* ---------- auth headers ---------- */

/** USPTO Open Data Portal (patents). Returns undefined when unconfigured. */
export function usptoOdpHeaders(): Record<string, string> | undefined {
  const key = env("USPTO_ODP_API_KEY");
  return key ? { "X-API-KEY": key } : undefined;
}

/** USPTO TSDR (trademark status by number). */
export function usptoTsdrHeaders(): Record<string, string> | undefined {
  const key = env("USPTO_TSDR_API_KEY");
  return key ? { "USPTO-API-KEY": key } : undefined;
}

/**
 * DataForSEO Basic auth, assembled from login and password at call time.
 *
 * prop deliberately does not accept the dashboard's pre-encoded Base64 value:
 * a single opaque string is far easier to paste somewhere public than a pair of
 * clearly-labelled secrets, and it cannot be partially redacted in logs.
 */
export function dataForSeoHeaders(): Record<string, string> | undefined {
  const login = env("DATAFORSEO_LOGIN");
  const password = env("DATAFORSEO_PASSWORD");
  if (!login || !password) return undefined;

  const encoded =
    typeof btoa === "function"
      ? btoa(`${login}:${password}`)
      : Buffer.from(`${login}:${password}`).toString("base64");

  return { Authorization: `Basic ${encoded}` };
}

/* ---------- trademark index ---------- */

/**
 * Markbase, the USPTO trademark index prop searches, because USPTO publishes no
 * owner-name trademark search of its own.
 *
 * The key is OPTIONAL and raises limits rather than unlocking the API: without
 * one the index answers on its open tier — verified at 30 requests a minute,
 * 1,000 a month, 10 results a page — and with one it answers on whatever plan
 * the key carries. So trademark coverage works out of the box and gets deeper
 * when a key is present, which is why `trademarkIndex` is unconditionally true
 * while `trademarkIndexKeyed` reports the difference.
 *
 * `x-api-key` is the header the index actually validates. Verified by probing:
 * a bogus value there answers `401 {"error":"invalid API key"}`, while the same
 * value sent as `Authorization`, `api-key` or `X-Markbase-Key` is ignored and
 * the request silently falls back to the open tier. Sending the key on the
 * wrong header would therefore look like it worked and quietly cost the
 * coverage the key was bought for. `http.server.ts` already lists `x-api-key`
 * among the headers it redacts from errors.
 */
export function markbaseHeaders(): Record<string, string> | undefined {
  const key = env("MARKBASE_API_KEY");
  return key ? { "x-api-key": key } : undefined;
}

export const markbaseBaseUrl = (): string => env("MARKBASE_BASE_URL") ?? "https://api.markbase.co";

/* ---------- vision ---------- */

/**
 * Anthropic, for reading an uploaded logo.
 *
 * UNLIKE EVERY OTHER CREDENTIAL HERE, this one is spent on something the user
 * supplied rather than on retrieving a public record. An uploaded logo may be
 * an unreleased brand, so the flow that uses this asks for consent first and
 * says where the image goes. A configured key is capability, never permission.
 *
 * `x-api-key` is the header Anthropic validates, and `anthropic-version` is
 * required on every request — omitting it fails the call rather than defaulting.
 */
export function anthropicHeaders(): Record<string, string> | undefined {
  const key = env("ANTHROPIC_API_KEY");
  return key
    ? {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      }
    : undefined;
}

export const anthropicBaseUrl = (): string =>
  env("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com";

/**
 * The model that reads logos. Overridable so a deployment can move without a
 * code change, but pinned by default: a silent model swap changes what prop
 * sees in a picture, and that is a product change, not a config one.
 */
export const visionModel = (): string => env("PROP_VISION_MODEL") ?? "claude-opus-5";

/** DataForSEO origin. The sandbox returns fixed data and costs nothing. */
export const dataForSeoBaseUrl = (): string =>
  env("DATAFORSEO_BASE_URL") ?? "https://api.dataforseo.com";
