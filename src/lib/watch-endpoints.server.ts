/**
 * `/api/watch/sweep` and `/api/watch/pending` — the two watch paths that are
 * real URLs rather than server functions.
 *
 * WHY NOT `createServerFn` FOR THESE. Everything else prop asks of its server
 * speaks the framework's own wire format to code already running in a page.
 * Neither caller here is a page:
 *
 *   * the SWEEP is called by pg_cron through pg_net, which makes one ordinary
 *     POST and knows nothing about seroval;
 *   * PENDING is called by the SERVICE WORKER, which runs outside the app
 *     entirely and has no router, no query client and no bundle.
 *
 * `src/server.ts` already owns the request before the router sees it, which is
 * where `og-image.server.ts` lives for the same reason.
 */
import { runSweep } from "@/services/watch/sweep.server";
import { pendingChanges } from "@/services/watch/watch.server";

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Neither answer is ever worth holding: one is a job report, the other is
      // read-once state.
      "cache-control": "no-store",
    },
  });

/**
 * Returns a Response for a watch path, or undefined for everything else — so
 * this costs one `startsWith` per request and nothing more.
 */
export async function serveWatchApi(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/watch/")) return undefined;

  if (url.pathname === "/api/watch/sweep") return await sweep(request);
  if (url.pathname === "/api/watch/pending") return await pending(request);
  return json({ error: "not found" }, 404);
}

async function sweep(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ error: "method" }, 405);

  /*
    THE TOKEN ARRIVES AND LEAVES; PROP NEVER HOLDS IT. pg_cron reads it out of
    `prop_push_keys` and sends it here, and every RPC the sweep makes takes it
    as an argument and verifies it. So there is no push credential in the
    deployment's configuration, and a caller who cannot produce the token gets
    an identical refusal to one who sends nothing.
  */
  const token = request.headers.get("x-prop-sweep") ?? "";
  if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: "refused" }, 401);

  const report = await runSweep(token);
  if (!report) return json({ error: "refused" }, 401);
  return json(report);
}

/**
 * The changes one browser has not been shown yet.
 *
 * A POST, because the endpoint is a capability and a capability does not belong
 * in a URL — it would land in a log, a referrer and a history entry. Reading is
 * also a WRITE here: the rows come back marked as shown, so the same change is
 * never announced twice.
 */
async function pending(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ error: "method" }, 405);

  let endpoint = "";
  try {
    const body = (await request.json()) as { endpoint?: unknown };
    endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  } catch {
    return json({ error: "body" }, 400);
  }

  // The shape a push service issues. Anything else never reaches Postgres.
  if (!/^https:\/\/[a-z0-9.-]+\//i.test(endpoint) || endpoint.length > 1000) {
    return json({ changes: [] });
  }

  return json({ changes: await pendingChanges(endpoint) });
}
