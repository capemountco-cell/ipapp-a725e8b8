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
import { DEFAULT_VISION_MODEL, parseVisionOrder, type VisionProvider } from "./vision";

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
    /*
     * Asked of the vendor chain rather than tested against one key name here.
     * Two copies of "which key means vision is on" would drift the moment a
     * vendor is added, and the failure is invisible: the screen would report
     * the logo search as unconfigured while it worked, or offer it while it
     * could not run.
     */
    logoVision: visionConfigured(),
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
 * The vision vendors, for reading an uploaded logo.
 *
 * UNLIKE EVERY OTHER CREDENTIAL HERE, these are spent on something the user
 * supplied rather than on retrieving a public record. An uploaded logo may be
 * an unreleased brand, so the flow that uses this asks for consent first and
 * says where the image goes. A configured key is capability, never permission.
 *
 * THE KEYS STAY IN THIS MODULE, like every other secret. `vision.server.ts`
 * makes the requests but never reads a key: it asks for assembled headers, the
 * same shape `markbaseHeaders` returns. Two modules reading credentials is how
 * a key ends up somewhere it should not be.
 *
 * Each vendor's key is accepted under the spellings people actually use. A key
 * set under a name prop does not read looks exactly like no key at all — the
 * logo search reports itself unconfigured and nobody can tell why.
 */
function visionKey(provider: VisionProvider): string | undefined {
  switch (provider) {
    case "openai":
      return env("OPENAI_API_KEY");
    case "google":
      return env("GEMINI_API_KEY") ?? env("GOOGLE_API_KEY") ?? env("GOOGLE_GENERATIVE_AI_API_KEY");
    case "anthropic":
      return env("ANTHROPIC_API_KEY");
  }
}

/** Which vendors are configured, in the order they should be asked. */
export function visionProviders(): VisionProvider[] {
  return parseVisionOrder(env("PROP_VISION_ORDER")).filter((provider) => !!visionKey(provider));
}

const visionConfigured = (): boolean => visionProviders().length > 0;

/**
 * The auth headers for one vendor, or undefined when it has no key.
 *
 * Returns headers rather than the key, so no caller ever holds a secret value.
 */
export function visionHeaders(provider: VisionProvider): Record<string, string> | undefined {
  const key = visionKey(provider);
  if (!key) return undefined;

  switch (provider) {
    case "openai":
      return { Authorization: `Bearer ${key}`, "content-type": "application/json" };
    case "google":
      // On a header, never in the query string: a URL is the part of a request
      // most likely to reach a log or a proxy trace.
      return { "x-goog-api-key": key, "content-type": "application/json" };
    case "anthropic":
      // `anthropic-version` is required on every request — omitting it fails
      // the call rather than defaulting.
      return {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      };
  }
}

/**
 * The Anthropic SDK still needs the raw key, being a client rather than a
 * request. Kept beside the other vision credentials so there is one place to
 * look, and used only by the Anthropic branch — which is not in the default
 * chain.
 */
export const anthropicKey = (): string | undefined => visionKey("anthropic");

/* ---------- Supabase, for a host that has no build-time env ---------- */

export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

/**
 * The PUBLIC Supabase pair, read from the server's environment.
 *
 * THIS IS THE ONE THING THIS MODULE DELIBERATELY HANDS TO THE BROWSER, and the
 * exception needs stating because the rest of the file exists to prevent
 * exactly that. Neither value is a secret. The URL is an address, and the
 * publishable key identifies the project while granting nothing on its own —
 * every table it reaches is gated by row level security. They are already meant
 * to be inlined into the client bundle by Vite, so serving them is the same two
 * values arriving in the same place by a different route. The SERVICE-ROLE key
 * is a different object entirely and must never be returned from here.
 *
 * WHY A ROUTE AROUND VITE IS NEEDED AT ALL. `VITE_` variables are substituted
 * into the bundle at BUILD time. A host that supplies configuration as runtime
 * secrets — which is how this deployment supplies every other credential —
 * therefore cannot populate them: the build never sees the value, so it
 * substitutes an empty string and the app silently decides it has no database.
 * Verified against the deployed bundle: all twenty chunks carried the Supabase
 * SDK and no project URL anywhere.
 *
 * `PROP_` IS FIRST BECAUSE THE OBVIOUS NAMES CANNOT BE SET. Lovable RESERVES the
 * `SUPABASE_` prefix for its own integration and refuses a secret named
 * `SUPABASE_URL` — so telling an operator to add one is advice they cannot
 * follow, and the app stays dark while the setting looks correct. `PROP_` is
 * the prefix this codebase already uses for its own configuration
 * (`PROP_VISION_ORDER`, `PROP_VISION_MODEL_*`) and no host reserves it.
 *
 * Every other spelling is still read, because each is right somewhere:
 * `SUPABASE_*` on a host that does not reserve it, `VITE_*` for the build-time
 * convention, `NEXT_PUBLIC_*` because Lovable demonstrably accepts it. Supabase
 * also renamed the anon key to the publishable key, so both of those are read
 * too. A value set under a name prop does not read looks exactly like no value
 * at all — the same rule the vision vendors follow.
 */
export function supabasePublicConfig(): SupabasePublicConfig | undefined {
  const url =
    env("PROP_SUPABASE_URL") ??
    env("SUPABASE_URL") ??
    env("VITE_SUPABASE_URL") ??
    env("NEXT_PUBLIC_SUPABASE_URL");

  const publishableKey =
    env("PROP_SUPABASE_PUBLISHABLE_KEY") ??
    env("PROP_SUPABASE_ANON_KEY") ??
    env("SUPABASE_PUBLISHABLE_KEY") ??
    env("SUPABASE_ANON_KEY") ??
    env("VITE_SUPABASE_PUBLISHABLE_KEY") ??
    env("VITE_SUPABASE_ANON_KEY") ??
    env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ??
    env("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  return url && publishableKey ? { url, publishableKey } : undefined;
}

export const anthropicBaseUrl = (): string =>
  env("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com";

export const openAiBaseUrl = (): string => env("OPENAI_BASE_URL") ?? "https://api.openai.com";

export const googleBaseUrl = (): string =>
  env("GOOGLE_BASE_URL") ?? "https://generativelanguage.googleapis.com";

/**
 * The model each vendor is asked for.
 *
 * Overridable so a deployment can move without a code change, but pinned by
 * default: a silent model swap changes what prop sees in a picture, and that is
 * a product change, not a config one. `PROP_VISION_MODEL` is the older
 * single-model spelling and still means Anthropic, which is what it named.
 */
export function visionModel(provider: VisionProvider): string {
  const override = env(`PROP_VISION_MODEL_${provider.toUpperCase()}`);
  if (override) return override;
  if (provider === "anthropic") return env("PROP_VISION_MODEL") ?? DEFAULT_VISION_MODEL[provider];
  return DEFAULT_VISION_MODEL[provider];
}

/** DataForSEO origin. The sandbox returns fixed data and costs nothing. */
export const dataForSeoBaseUrl = (): string =>
  env("DATAFORSEO_BASE_URL") ?? "https://api.dataforseo.com";
