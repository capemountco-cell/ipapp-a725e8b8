/**
 * Asks a DEPLOYED prop what its server can actually reach.
 *
 * WHY THIS EXISTS. A missing server secret is invisible from outside. The app
 * builds, deploys, serves every page, and then quietly reports the feature that
 * needed the secret as unavailable — which reads as a bug in the feature. That
 * has now cost several rounds of "why won't this work?", each one a manual
 * investigation ending in a one-line answer. This turns it into one command.
 *
 * WHAT IT ASKS. Only the two server functions that take no argument, change
 * nothing and cost nothing: `getSourceStatus` and `getSupabasePublicConfig`.
 * Both were built to return booleans and public values rather than secrets, so
 * asking a live deployment is the same disclosure the app already makes to
 * every visitor.
 *
 * WHAT IT WILL NOT ASK. `readLogo` and `compareLogo` spend a metered vision
 * call and claim a slice of the shared daily allowance. A diagnostic that bills
 * the product it is diagnosing is not a diagnostic. ASKED is the whole list —
 * do not add a handler here without checking it is free and idempotent.
 *
 * WHAT IT PRINTS. Booleans, vendor labels, and the Supabase project HOST. Never
 * a key: `getSupabasePublicConfig` returns a publishable key, which is public,
 * and this still does not print it — a diagnostic that echoes credentials into
 * a terminal, a screenshot or a CI log teaches the wrong habit.
 *
 * HOW TO RUN IT.
 *
 *     bun run build                       # ids come from the build output
 *     bun run scripts/check-deployment.ts # defaults to the published app
 *     bun run scripts/check-deployment.ts https://some-other-host
 */
import { readdir, readFile } from "node:fs/promises";

const DEFAULT_HOST = "https://iprop.lovable.app";

/**
 * The handlers this may call. Free and idempotent, both of them.
 *
 * Keyed by the export name `createServerFn` generates, which is what the build
 * manifest maps an id to.
 */
const ASKED = {
  sourceStatus: "getSourceStatus_createServerFn_handler",
  supabaseConfig: "getSupabasePublicConfig_createServerFn_handler",
} as const;

/* ---------- resolving the ids ---------- */

/**
 * Server-function ids are hashes the build produces, so they are READ from the
 * build rather than pinned here. A pinned id goes stale silently: the call
 * comes back as an error the script would report as "the deployment is broken",
 * when the truth is that this file is out of date.
 */
export function parseResolverManifest(source: string): Record<string, string> {
  const ids: Record<string, string> = {};
  // "<64 hex>": { functionName: "<name>"
  const entry = /"([0-9a-f]{64})":\s*\{\s*functionName:\s*"([^"]+)"/g;

  for (const [, id, name] of source.matchAll(entry)) {
    if (id && name) ids[name] = id;
  }
  return ids;
}

async function serverFnIds(): Promise<Record<string, string>> {
  const dir = ".output/server";

  let files: string[];
  try {
    files = await readdir(dir);
  } catch {
    throw new Error(`No build found at ${dir}. Run \`bun run build\` first.`);
  }

  const resolver = files.find((name) => name.includes("server-fn-resolver"));
  if (!resolver) throw new Error(`No server-function resolver in ${dir}. Run \`bun run build\`.`);

  return parseResolverManifest(await readFile(`${dir}/${resolver}`, "utf8"));
}

/* ---------- calling one ---------- */

/**
 * The headers TanStack Start's own client sends, and one it does not.
 *
 * `x-tsr-serverFn` is the client's. `Origin` is the CSRF middleware's: a
 * request carrying none of `Sec-Fetch-Site`, `Origin` or `Referer` is refused
 * with a bare `403 Forbidden`, which is indistinguishable from a route that
 * does not exist. That 403 is what a plain `curl` gets, and it sent this
 * investigation looking for a deploy problem that was not there.
 */
const headersFor = (host: string): Record<string, string> => ({
  "x-tsr-serverFn": "true",
  accept: "application/json",
  origin: new URL(host).origin,
});

/** The envelope every server-function response is wrapped in. */
interface Envelope {
  result?: unknown;
  error?: unknown;
}

async function callServerFn(host: string, id: string): Promise<unknown> {
  const response = await fetch(`${new URL(host).origin}/_serverFn/${id}`, {
    headers: headersFor(host),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${String(response.status)} ${response.statusText}`);
  }

  const envelope = decodeEnvelope(await response.text());
  if (envelope.error !== undefined) throw new Error(String(envelope.error));
  return envelope.result;
}

/**
 * The response is a seroval node tree, decoded here rather than with seroval.
 *
 * WHY NOT THE LIBRARY. seroval is a TRANSITIVE dependency of the framework, and
 * this file would be the only thing importing it directly — a hoisting change
 * or a version bump breaks the check with no warning. Worse, the dialect is
 * version-sensitive: `fromJSON` THROWS on this payload and `fromCrossJSON`
 * reads it, so a mismatched copy fails in a way that looks like a bad response
 * from the deployment.
 *
 * The envelope holds booleans, strings, arrays and plain objects and nothing
 * else, so the subset below is the whole format for this purpose — and anything
 * outside it THROWS rather than being guessed at. A decoder that quietly
 * returns `undefined` for a node it does not know would turn a format change
 * into "the server has no Supabase configuration", which is precisely the false
 * report this script exists to prevent.
 */
type Node = { t: number; s?: unknown; i?: number; a?: Node[]; p?: { k: string[]; v: Node[] } };

/** Indexed by seroval's own constant table. Order is load-bearing. */
const CONSTANTS = [null, undefined, true, false, -0, Infinity, -Infinity, NaN];

export function decodeEnvelope(body: string): Envelope {
  return decodeNode(JSON.parse(body) as Node, new Map()) as Envelope;
}

function decodeNode(node: Node, seen: Map<number, unknown>): unknown {
  const remember = (value: unknown) => {
    if (node.i !== undefined) seen.set(node.i, value);
    return value;
  };

  switch (node.t) {
    case 0: // Number
    case 1: // String
      return node.s;
    case 2: // Constant
      return CONSTANTS[node.s as number];
    case 4: // IndexedValue — a node already decoded, referenced again
      return seen.get(node.i as number);
    case 9: {
      // Array. Registered before its children are decoded, like the object
      // case, so a value that refers back to its own container resolves.
      const array: unknown[] = [];
      remember(array);
      for (const child of node.a ?? []) array.push(decodeNode(child, seen));
      return array;
    }
    case 10: // Object
    case 11: {
      // NullConstructor — `Object.create(null)`, which the request context is
      const object: Record<string, unknown> = {};
      remember(object);
      const { k = [], v = [] } = node.p ?? {};
      k.forEach((key, index) => {
        const child = v[index];
        if (child) object[key] = decodeNode(child, seen);
      });
      return object;
    }
    default:
      throw new Error(
        `Unsupported response node (seroval type ${String(node.t)}). The wire format changed — update decodeNode.`,
      );
  }
}

/* ---------- the report ---------- */

interface SourceStatusShape {
  usptoPatents: boolean;
  usptoTrademarkStatus: boolean;
  entityResolution: boolean;
  trademarkIndex: boolean;
  trademarkIndexKeyed: boolean;
  euTrademarks: boolean;
  logoVision: boolean;
  /** Optional: a deployment published before it existed does not send it. */
  federalCourts?: boolean;
  /*
    NO `visionProviders`. It was here, and it was read as
    `status.visionProviders.join(", ")` — which threw on every real deployment
    from the moment § vendor anonymity removed the field from `SourceStatus`,
    because a diagnostic that crashes reports nothing at all. The check-suite
    fixture still carried the old shape, so the tests agreed with a server that
    no longer exists. `source-status.test.ts` asserts the field's ABSENCE; this
    file is the other end of that same rule.
  */
}

const mark = (on: boolean) => (on ? "yes" : "no ");

/**
 * One line per capability, and a plain sentence for anything missing that the
 * product needs. Configuration is REPORTED, not failed: a deployment with no
 * patent key is a supported deployment, and prop says so on screen rather than
 * pretending the register is empty.
 */
export function capabilityReport(
  status: SourceStatusShape,
  supabaseUrl: string | undefined,
): string[] {
  const lines = [
    `  ${mark(status.usptoPatents)}  USPTO patents           USPTO_ODP_API_KEY`,
    `  ${mark(status.trademarkIndex)}  trademark index         open tier, no key needed`,
    `  ${mark(status.trademarkIndexKeyed)}  trademark index keyed   MARKBASE_API_KEY`,
    /*
      BOTH HALVES OR NEITHER. EUIPO needs a client id AND a secret at once —
      the id on one header, a bearer token minted from both on another — and
      probed live, every header alone and no header at all answer the identical
      `401 "Invalid client id or secret"`. The error cannot tell a deployment
      which half is missing; this line can, which is the whole reason it names
      the pair rather than one variable.
    */
    `  ${mark(status.euTrademarks)}  EU trade marks          EUIPO_CLIENT_ID + EUIPO_CLIENT_SECRET`,
    `  ${mark(status.logoVision)}  logo vision             ${
      status.logoVision ? "a vendor key reached the server" : "no vendor configured"
    }`,
    `  ${mark(status.federalCourts === true)}  federal court dockets   ${
      status.federalCourts === undefined ? "not reported by this build" : "COURTLISTENER_API_TOKEN"
    }`,
    `  ${mark(supabaseUrl !== undefined)}  Supabase                ${
      supabaseUrl ?? "PROP_SUPABASE_URL + PROP_SUPABASE_PUBLISHABLE_KEY"
    }`,
  ];

  const missing: string[] = [];
  if (!status.logoVision) {
    missing.push(
      "The logo search cannot read an image: no vision key reached the server. Set OPENAI_API_KEY (and GEMINI_API_KEY as the fallback).",
    );
  }
  if (supabaseUrl === undefined) {
    missing.push(
      "The logo search has no allowance to claim, so it refuses before spending anything. Set PROP_SUPABASE_URL and PROP_SUPABASE_PUBLISHABLE_KEY as SERVER secrets — `VITE_` names are substituted at build time and a runtime secret can never reach one. On Lovable, a secret added after the last publish reaches the preview immediately and the published app only on the next publish.",
    );
  }

  return missing.length > 0 ? [...lines, "", ...missing] : lines;
}

/* ---------- entry ---------- */

async function main(): Promise<number> {
  const host = process.argv[2] ?? DEFAULT_HOST;
  const ids = await serverFnIds();

  const idFor = (name: string): string => {
    const id = ids[name];
    if (!id) throw new Error(`No id for ${name} in the build manifest.`);
    return id;
  };

  console.log(`\n${new URL(host).origin}\n`);

  const status = (await callServerFn(host, idFor(ASKED.sourceStatus))) as SourceStatusShape;
  const supabase = (await callServerFn(host, idFor(ASKED.supabaseConfig))) as {
    url: string;
  } | null;

  // The host, never the key. It identifies the project, which is the whole
  // question, and discloses nothing the browser is not already told.
  const supabaseHost = supabase ? new URL(supabase.url).host : undefined;

  for (const line of capabilityReport(status, supabaseHost)) console.log(line);
  console.log("");

  return 0;
}

if (import.meta.main) {
  process.exit(
    await main().catch((error: unknown) => {
      console.error(
        `\ncould not check: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      return 1;
    }),
  );
}
