/**
 * `/robots.txt`, `/sitemap.xml` and `/sitemaps/*.xml` — what a crawler reads
 * before it reads a page.
 *
 * WHY BEFORE THE ROUTER, like the card images: a crawler wants XML or plain
 * text from one GET, and runs no code. `src/server.ts` already owns the request.
 *
 * THE RECORD LIST COMES FROM THE REGISTER SPINE (`prop_marks`), never from the
 * third-party index. A sitemap of twelve million marks walked page by page
 * through a metered search would spend a year of quota on one crawl; the spine
 * is USPTO's own bulk data, held locally, readable by the publishable key.
 *
 * A SPINE THAT CANNOT BE READ PRODUCES NO RECORD SITEMAPS, NOT EMPTY ONES THAT
 * CLAIM TO BE COMPLETE. The index then lists the static pages alone, which is
 * § Live sources rule 6 in a crawler's terms: an unread table is not a register
 * with nothing in it.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig } from "@/services/live/credentials.server";
import { courtCasePath } from "@/services/live/court-cases";
import {
  SITEMAP_PREFIX,
  STATIC_PAGES,
  markPath,
  prefixRange,
  prefixesBetween,
  robotsTxt,
  sitemapIndex,
  urlSet,
} from "@/services/seo/policy";

const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i;
const CONFIGURED = (import.meta.env.VITE_SITE_URL ?? "").replace(/\/$/, "");

/** The same rule `requestOrigin()` follows, read off a raw Request. */
function originOf(request: Request): string {
  if (CONFIGURED) return CONFIGURED;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || url.host;
  if (!HOST.test(host)) return "";
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwarded || url.protocol.replace(":", "");
  if (proto !== "https" && proto !== "http") return "";
  return `${proto}://${host}`;
}

const client = () => {
  const config = supabasePublicConfig();
  if (!config) return undefined;
  return createClient(config.url, config.publishableKey, { auth: { persistSession: false } });
};

const text = (body: string, type: string, cache: string): Response =>
  new Response(body, {
    headers: { "content-type": `${type}; charset=utf-8`, "cache-control": cache },
  });

/*
  A DAY AT THE EDGE. The spine is refreshed by a bulk ingest, not by the minute,
  and a crawler fetching a ten-thousand-row file should not cost ten queries
  every time. A failure is cached for five minutes, so a database blip does not
  hide the records for a day.
*/
const LONG = "public, max-age=3600, s-maxage=86400";
const SHORT = "public, max-age=300";

/**
 * The four-digit prefixes the spine holds. `prop_sitemap_prefixes()` answers
 * with a loose index scan; without it, the range between the lowest and highest
 * serial is listed instead — over-listing is safe, an empty sitemap is valid.
 */
async function prefixes(): Promise<string[] | undefined> {
  const supabase = client();
  if (!supabase) return undefined;

  const rpc = await supabase.rpc("prop_sitemap_prefixes");
  if (!rpc.error && Array.isArray(rpc.data)) {
    return (rpc.data as unknown[])
      .map((p) => (typeof p === "string" ? p : (p as { prefix?: string })?.prefix))
      .filter((p): p is string => typeof p === "string" && SITEMAP_PREFIX.test(p));
  }

  const [low, high] = await Promise.all([
    supabase
      .from("prop_marks")
      .select("serial_number")
      .order("serial_number", { ascending: true })
      .limit(1),
    supabase
      .from("prop_marks")
      .select("serial_number")
      .order("serial_number", { ascending: false })
      .limit(1),
  ]);
  if (low.error || high.error) return undefined;
  const min = (low.data?.[0] as { serial_number?: string } | undefined)?.serial_number;
  const max = (high.data?.[0] as { serial_number?: string } | undefined)?.serial_number;
  if (!min || !max) return [];
  return prefixesBetween(min, max);
}

/**
 * Every mark under one prefix that has words to be a page about.
 *
 * KEYSET, NOT OFFSET, and the loop does not assume a page size. PostgREST caps
 * a response at the project's `max_rows`, which this code cannot read; asking
 * for the next serial after the last one returned works whatever that cap is.
 * A design-only mark carries no words and its record page says so — it is not
 * listed, because a page with no subject is not one to offer a search engine.
 */
async function marksUnder(prefix: string): Promise<string[] | undefined> {
  const supabase = client();
  if (!supabase) return undefined;
  const { from, to } = prefixRange(prefix);

  const paths: string[] = [];
  let after = "";
  for (let i = 0; i < 25; i += 1) {
    let query = supabase
      .from("prop_marks")
      .select("serial_number, word_mark")
      .lt("serial_number", to)
      .not("word_mark", "is", null)
      .order("serial_number", { ascending: true })
      .limit(1000);
    query = after ? query.gt("serial_number", after) : query.gte("serial_number", from);

    const { data, error } = await query;
    // A partial file would read as complete, so a failure mid-walk is a failure.
    if (error) return undefined;
    const rows = (data ?? []) as Array<{ serial_number: string; word_mark: string | null }>;
    if (rows.length === 0) break;
    for (const row of rows) {
      if (/^\d{8}$/.test(row.serial_number) && row.word_mark?.trim()) {
        paths.push(markPath(row.serial_number, row.word_mark));
      }
    }
    after = rows[rows.length - 1]!.serial_number;
  }
  return paths;
}

const MARKS_FILE = /^\/sitemaps\/marks\/(\d{4})\.xml$/;

/** Answers a crawler's request, or returns undefined for every other path. */
export async function serveSeo(request: Request): Promise<Response | undefined> {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  const { pathname } = new URL(request.url);

  if (pathname === "/robots.txt") {
    return text(robotsTxt(originOf(request)), "text/plain", LONG);
  }

  if (pathname === "/sitemap.xml") {
    const origin = originOf(request);
    const held = await prefixes().catch(() => undefined);
    const files = [
      "/sitemaps/pages.xml",
      "/sitemaps/cases.xml",
      ...(held ?? []).map((p) => `/sitemaps/marks/${p}.xml`),
    ];
    return text(sitemapIndex(origin, files), "application/xml", held ? LONG : SHORT);
  }

  if (pathname === "/sitemaps/pages.xml") {
    return text(urlSet(originOf(request), STATIC_PAGES), "application/xml", LONG);
  }

  /*
    FEDERAL CASES, FROM BIRD'S COPY ONLY. A crawler fetching this file daily is
    also what keeps the copy fresh: the refresh is claimed in Postgres and runs
    at most every six hours, whoever triggers it. `lastmod` is the docket's own
    last change where CourtListener stated one, else the filing date.
  */
  if (pathname === "/sitemaps/cases.xml") {
    const { refreshRecent } = await import("@/services/live/court-cases.server");
    const { readSitemapCases } = await import("@/services/live/court-store.server");
    await refreshRecent(new Date()).catch(() => false);
    const cases = await readSitemapCases().catch(() => undefined);
    if (!cases)
      return new Response("Not available", { status: 503, headers: { "retry-after": "300" } });
    return text(
      urlSet(
        originOf(request),
        cases.map((c) => ({ path: courtCasePath(c), lastmod: c.modified ?? c.filed })),
      ),
      "application/xml",
      LONG,
    );
  }

  const match = MARKS_FILE.exec(pathname);
  if (match) {
    const paths = await marksUnder(match[1]!).catch(() => undefined);
    if (!paths)
      return new Response("Not available", { status: 503, headers: { "retry-after": "300" } });
    return text(urlSet(originOf(request), paths), "application/xml", LONG);
  }

  return undefined;
}
