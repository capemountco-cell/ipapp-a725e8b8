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
import { PINNED_SUPABASE } from "../supabase-project";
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
   * EUIPO's EU trade mark register — the EU-wide right, plus the Madrid
   * registrations that designate the EU.
   *
   * Needs BOTH halves of the credential, which is a real requirement rather
   * than belt-and-braces: the gateway wants the client id on a header AND a
   * bearer token minted from the id and secret together. Half a credential
   * authenticates nothing, so reporting it as configured would offer a search
   * that always 401s.
   */
  euTrademarks: boolean;
  /**
   * Reading an uploaded logo with a vision model.
   *
   * The one capability here that sends USER CONTENT to a third party rather
   * than fetching public records, which is why the upload flow asks before it
   * runs rather than treating this boolean as permission.
   */
  logoVision: boolean;
  /**
   * Federal court dockets, through CourtListener's RECAP archive. Free, but
   * every search needs a token — anonymous calls answer `401`.
   */
  federalCourts: boolean;
}

export function capabilities(): SourceCapabilities {
  return {
    usptoPatents: !!env("USPTO_ODP_API_KEY"),
    usptoTrademarkStatus: !!env("USPTO_TSDR_API_KEY"),
    entityResolution: !!env("DATAFORSEO_LOGIN") && !!env("DATAFORSEO_PASSWORD"),
    trademarkIndex: true,
    trademarkIndexKeyed: !!env("MARKBASE_API_KEY"),
    /*
      A CREDENTIAL WITH NOWHERE TO SPEND IT IS NOT A CONFIGURED SOURCE. Both
      halves of the pair AND a token endpoint to mint against — see
      `euipoTokenUrl`, where a non-sandbox base URL resolves to one only when
      `EUIPO_AUTH_URL` is set explicitly.
    */
    euTrademarks: !!env("EUIPO_CLIENT_ID") && !!env("EUIPO_CLIENT_SECRET") && !!euipoTokenUrl(),
    /*
     * Asked of the vendor chain rather than tested against one key name here.
     * Two copies of "which key means vision is on" would drift the moment a
     * vendor is added, and the failure is invisible: the screen would report
     * the logo search as unconfigured while it worked, or offer it while it
     * could not run.
     */
    logoVision: visionConfigured(),
    federalCourts: !!env("COURTLISTENER_API_TOKEN"),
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

/**
 * CourtListener (Free Law Project). The token travels as `Token <key>` on
 * `Authorization`, which is the scheme its API documents.
 */
export function courtListenerHeaders(): Record<string, string> | undefined {
  const key = env("COURTLISTENER_API_TOKEN");
  return key ? { Authorization: `Token ${key}` } : undefined;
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

/* ---------- EUIPO ---------- */

/**
 * EUIPO's trade mark search, which needs TWO things at once.
 *
 * The published security scheme is an AND, not a choice: `ClientID` (the
 * client id on `X-IBM-Client-Id`) together with an OAuth2 client-credentials
 * bearer token. Probing the live endpoint with each header alone returns the
 * identical `401 "Invalid client id or secret"`, so a half-configured
 * deployment cannot tell which half it is missing — hence both are required
 * before `euTrademarks` reports true.
 *
 * THE SECRET NEVER LEAVES THIS MODULE. `euipoClientId` is returned because it
 * travels on a header of every request and the token exchange needs it; the
 * secret is reachable only through `euipoTokenForm`, which returns the encoded
 * body rather than the value, so no caller ever holds it as a string it could
 * log. `http.server.ts` redacts `x-ibm-client-id` and `authorization` from
 * error reports.
 */
export const euipoClientId = (): string | undefined => env("EUIPO_CLIENT_ID");

/** The token request body, assembled here so the secret stays in this file. */
export function euipoTokenForm(): URLSearchParams | undefined {
  const id = env("EUIPO_CLIENT_ID");
  const secret = env("EUIPO_CLIENT_SECRET");
  if (!id || !secret) return undefined;

  return new URLSearchParams({
    grant_type: "client_credentials",
    scope: "uid",
    client_id: id,
    client_secret: secret,
  });
}

/**
 * The API host. SANDBOX BY DEFAULT, and that default is deliberate.
 *
 * A subscription is approved per environment, and sandbox is the one that
 * arrives first. Defaulting to production would mean a fresh sandbox key 401s
 * against a host it was never issued for — indistinguishable, from the error
 * alone, from a bad key. Set `EUIPO_BASE_URL` to the production host once that
 * subscription is granted.
 */
export const euipoBaseUrl = (): string =>
  env("EUIPO_BASE_URL") ?? "https://api-sandbox.euipo.europa.eu";

/**
 * The token host, DERIVED from the API host rather than configured beside it.
 *
 * Two independent settings is two chances to pair a sandbox key with a
 * production token endpoint, which fails as a 401 that blames the credential.
 * `api-sandbox.` pairs with `auth-sandbox.`, `api.` with `auth.`; an explicit
 * `EUIPO_AUTH_URL` still wins for a host neither pattern predicts.
 */
export function euipoTokenUrl(): string | undefined {
  const explicit = env("EUIPO_AUTH_URL");
  if (explicit) return explicit;

  /*
   * BOTH HOSTS ARE NAMED BY THEIR OWN DISCOVERY DOCUMENT, and neither is a
   * pattern any more — because the pattern was wrong and cost a working
   * deployment its EU register.
   *
   * The rule used to be `api-sandbox.` pairs with `auth-sandbox.`, so `api.`
   * pairs with `auth.`. The sandbox half is right:
   * `auth-sandbox.euipo.europa.eu` serves
   * `/.well-known/openid-configuration`, and that document names
   * `/oidc/accessToken` as its `token_endpoint`, lists `client_credentials`
   * among its grants and both `uid` and `trademark-search.trademarks.read`
   * among its scopes — exactly the request assembled below.
   *
   * The production half was invention. `auth.euipo.europa.eu` answers `502` on
   * EVERY path, `/` and its discovery document included — EUIPO's own F5, not
   * anything in front of it: the sandbox host answers through
   * `Server: istio-envoy`, this one carries no such header, and the two resolve
   * to adjacent EUIPO addresses. So an operator who set `EUIPO_BASE_URL` to
   * production, exactly as `.env.example` told them to, got a correct
   * credential with nowhere to mint against and a reader told the EU register
   * could not be reached.
   *
   * Production's real authorisation server is CAS, on the main site and at a
   * DIFFERENT PATH — `oidcAccessToken`, not `accessToken`, so no host swap
   * could ever have found it. Its discovery document names it, it lists
   * `client_credentials`, `uid` and `trademark-search.trademarks.read`, and
   * posting this exact body with a bogus id and secret answers `401`: a route
   * that exists, rejecting a credential.
   *
   * A base URL matching neither still resolves to nothing rather than to a
   * guess. That is what put this bug here in the first place.
   */
  const base = euipoBaseUrl();
  if (base.includes("api-sandbox.")) {
    return "https://auth-sandbox.euipo.europa.eu/oidc/accessToken";
  }
  if (base.includes("api.euipo.europa.eu")) {
    return "https://euipo.europa.eu/cas-server-webapp/oidc/oidcAccessToken";
  }
  return undefined;
}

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
  // An operator override first, then the project pinned in source, then the
  // host's own injection — see `services/supabase-project.ts`.
  const override = env("PROP_SUPABASE_URL");
  const overrideKey = env("PROP_SUPABASE_PUBLISHABLE_KEY") ?? env("PROP_SUPABASE_ANON_KEY");
  if (override && overrideKey) return { url: override, publishableKey: overrideKey };
  if (PINNED_SUPABASE) return PINNED_SUPABASE;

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

/* ---------- the operator's own door ---------- */

const sha256 = async (value: string): Promise<Uint8Array> =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));

/**
 * Constant-time comparison of two secrets.
 *
 * `===` on a secret leaks its prefix through timing: it returns on the first
 * differing byte, so someone who can measure the response learns the password
 * one character at a time. Comparing the SHA-256 DIGESTS rather than the
 * strings makes that constant-time by construction — both operands are always
 * 32 bytes, so neither the length nor the content of the input can steer how
 * long the loop runs. Comparing the raw strings needs length-padding games that
 * are easy to write subtly wrong.
 */
async function secretsMatch(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

/*
 * THE OPERATOR CREDENTIAL USED TO LIVE HERE, AND IT DOES NOT ANY MORE.
 *
 * `adminConfigured`, `verifyAdmin` and `adminSessionKey` read
 * `PROP_ADMIN_PASSWORD`, `PROP_ADMIN_PIN` and `PROP_ADMIN_SESSION_SECRET`. The
 * arrangement was sound and the requirement was not: a deployment that had not
 * set them showed its own operator a panel naming two server secrets to add and
 * telling them to publish — a chore nothing else in prop asks of anybody, and
 * one that is invisible from the code, so a working deployment sat dark behind
 * it with everything else about it correct.
 *
 * The credential is CLAIMED now, and it lives in Postgres:
 * `services/admin/credential.ts` derives it, `credential.server.ts` puts it to
 * the database, `0015_prop_admin.sql` holds it. There is no operator secret in
 * this file and there should never be one again — a credential that has to be
 * configured is a credential that is unset on the day it is needed.
 */

export interface SupabaseServiceConfig {
  url: string;
  serviceRoleKey: string;
}

/**
 * The SERVICE-ROLE pair. Server-only, and never returned to a browser.
 *
 * It bypasses row level security entirely, which is exactly why the site
 * settings table has no write policy at all: writes arrive through this key
 * from a server function that has already checked the operator session, and
 * through nothing else. The same arrangement `prop_design_index` uses for
 * ingestion.
 *
 * `scripts/server-only.test.ts` permits the mention here because this file is
 * `.server.ts`; it would fail the build in any client-reachable module.
 */
export function supabaseServiceConfig(): SupabaseServiceConfig | undefined {
  /*
    A SERVICE KEY BELONGS TO ONE PROJECT. With the project pinned in source and
    no operator override, the host's own `SUPABASE_SERVICE_ROLE_KEY` is the key
    for the project that stopped answering, and pairing it with the pinned URL
    would fail every read as a bad credential. So only the operator's `PROP_`
    key is accepted for the pinned project; without one the panel's
    service-role reads are honestly unavailable rather than wrongly keyed.
  */
  if (PINNED_SUPABASE && !env("PROP_SUPABASE_URL")) {
    const pinnedKey = env("PROP_SUPABASE_SERVICE_ROLE_KEY") ?? env("PROP_SUPABASE_SECRET_KEY");
    return pinnedKey ? { url: PINNED_SUPABASE.url, serviceRoleKey: pinnedKey } : undefined;
  }

  const url =
    env("PROP_SUPABASE_URL") ??
    env("SUPABASE_URL") ??
    env("VITE_SUPABASE_URL") ??
    env("NEXT_PUBLIC_SUPABASE_URL");

  const serviceRoleKey =
    env("PROP_SUPABASE_SERVICE_ROLE_KEY") ??
    env("SUPABASE_SERVICE_ROLE_KEY") ??
    env("PROP_SUPABASE_SECRET_KEY") ??
    env("SUPABASE_SECRET_KEY");

  return url && serviceRoleKey ? { url, serviceRoleKey } : undefined;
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
