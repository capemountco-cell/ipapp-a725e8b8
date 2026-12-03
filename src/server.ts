import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { serveOgImage } from "./lib/og-image.server";
import { serveSeo } from "./lib/seo-endpoints.server";
import { serveWatchApi } from "./lib/watch-endpoints.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/*
  A RECORD PAGE A CRAWLER FETCHES IS SERVED FROM THE EDGE, NOT RE-RENDERED.
  `/mark/{serial}` resolves through a metered, rate-limited index, and a search
  engine crawling hundreds of thousands of them would spend a month's quota in
  days — and get errors once it ran out. So a page the route itself marked
  `s-maxage` (a FOUND record; a failed lookup sends `no-store`) is kept at the
  edge and served from there.

  Only GET, only these paths, and only what the route opted in. The Cache API
  honours the response's own Cache-Control, so the route decides how long; this
  only decides whether the edge is asked at all. Where there is no Cache API
  (any runtime but a Worker) it is simply skipped.
*/
const CACHEABLE_PAGE = /^\/(mark|owner|case)\//;

type EdgeCache = {
  match(r: Request): Promise<Response | undefined>;
  put(r: Request, res: Response): Promise<void>;
};
type WaitUntil = { waitUntil?: (p: Promise<unknown>) => void };

async function withEdgeCache(
  request: Request,
  ctx: unknown,
  produce: () => Promise<Response | undefined>,
  only?: RegExp,
): Promise<Response | undefined> {
  const cache = (globalThis as { caches?: { default?: EdgeCache } }).caches?.default;
  const url = new URL(request.url);
  if (!cache || request.method !== "GET" || (only && !only.test(url.pathname))) {
    return produce();
  }

  const key = new Request(url.toString(), { method: "GET" });
  try {
    const hit = await cache.match(key);
    if (hit) return marked(hit, "hit");
  } catch {
    // An unreadable cache is a miss, never a failure of the page.
  }

  const response = await produce();
  // A response setting a cookie is somebody's, never everybody's.
  if (
    response &&
    response.status === 200 &&
    !response.headers.has("set-cookie") &&
    /s-maxage=\d+/.test(response.headers.get("cache-control") ?? "")
  ) {
    const stored = cache.put(key, response.clone()).catch(() => undefined);
    (ctx as WaitUntil | undefined)?.waitUntil?.(stored);
    return marked(response, "stored");
  }
  return response && marked(response, "bypass");
}

/*
  WHETHER THE EDGE ANSWERED IS SAID ON THE RESPONSE, because nothing else can
  tell. The host rewrites `cache-control` on its way out, so the header a
  crawler sees says nothing about whether this Worker kept the page — and a
  cache nobody can observe is one nobody can tell is broken. `hit`, `stored`
  (rendered and kept) or `bypass` (rendered, not cacheable). Names no secret.
*/
function marked(response: Response, state: "hit" | "stored" | "bypass"): Response {
  const out = new Response(response.body, response);
  out.headers.set("x-prop-edge", state);
  return out;
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      /*
        BEFORE THE ROUTER, because a link preview is fetched by a scraper that
        runs no JavaScript and wants image bytes rather than a page. It returns
        undefined for every other path, so this costs one `startsWith` per
        request. See `lib/og-image.server.ts`.
      */
      const card = await serveOgImage(request);
      if (card) return card;

      /*
        ALSO BEFORE THE ROUTER, and for a related reason: neither caller is a
        page. The sweep is pg_cron posting through pg_net, and the pending read
        is the service worker, which runs outside the app and has no router.
        See `lib/watch-endpoints.server.ts`.
      */
      const watch = await serveWatchApi(request);
      if (watch) return watch;

      /*
        AND THE CRAWLER'S OWN FILES — robots.txt and the sitemaps — which are
        plain text and XML for a client that runs nothing. See
        `lib/seo-endpoints.server.ts`.
      */
      const seo = await withEdgeCache(request, ctx, () => serveSeo(request));
      if (seo) return seo;

      const handler = await getServerEntry();
      const render = async () =>
        normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx));
      return (await withEdgeCache(request, ctx, render, CACHEABLE_PAGE)) ?? (await render());
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
