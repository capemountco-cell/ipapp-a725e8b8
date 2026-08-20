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
   * key, because the default index is open — a key only swaps the provider.
   */
  trademarkIndex: boolean;
}

export function capabilities(): SourceCapabilities {
  return {
    usptoPatents: !!env("USPTO_ODP_API_KEY"),
    usptoTrademarkStatus: !!env("USPTO_TSDR_API_KEY"),
    entityResolution: !!env("DATAFORSEO_LOGIN") && !!env("DATAFORSEO_PASSWORD"),
    trademarkIndex: true,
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
 * Third-party USPTO trademark index, used because USPTO publishes no
 * owner-name trademark search of its own.
 *
 * Both settings are optional: the default index needs no credential, so
 * trademark coverage works out of the box. Set `TRADEMARK_API_KEY` to swap in
 * a paid index without any code change.
 */
export function trademarkIndexHeaders(): Record<string, string> | undefined {
  const key = env("TRADEMARK_API_KEY");
  return key ? { Authorization: `Bearer ${key}` } : undefined;
}

export const trademarkIndexBaseUrl = (): string | undefined => env("TRADEMARK_API_BASE_URL");

/** DataForSEO origin. The sandbox returns fixed data and costs nothing. */
export const dataForSeoBaseUrl = (): string =>
  env("DATAFORSEO_BASE_URL") ?? "https://api.dataforseo.com";
