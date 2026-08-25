/**
 * `/og/mark/{serial}.png` and `/og/patent/{number}.png` — the pictures a shared
 * link previews with.
 *
 * WHY A REAL ENDPOINT AND NOT A SERVER FUNCTION. Everything else prop asks of
 * its server goes through `createServerFn`, which speaks JSON to code that is
 * already running. A scraper is not running any code: it reads `og:image` out
 * of the HTML and makes one ordinary GET, so this has to be a URL that answers
 * with image bytes. `src/server.ts` already owns the request before the router
 * sees it, which is the natural place for that.
 *
 * IT IS CACHED HARD, because it is expensive and its subject does not change. A
 * patent card pulls the whole published document — about a megabyte — and
 * decodes two pages of it. A scraper fetches an image once per link and several
 * scrapers may see the same link, so the edge holds it for a week and a browser
 * for a day. The pictures are register facts, not readings: a mark's drawing is
 * the drawing that was filed.
 *
 * A FAILURE REDIRECTS TO PROP'S OWN CARD RATHER THAN 404ing. A card whose image
 * cannot be fetched renders with NO image, which is precisely the fault this
 * endpoint exists to fix — so an unpublished application, a mark with no
 * drawing on file and a source that could not be reached all still leave the
 * recipient with a picture.
 */

/** The default card, which every failure falls back to. */
const FALLBACK = "/og.png";

const CACHE = "public, max-age=86400, s-maxage=604800";

/*
  Two shapes only, and both are anchored. A loose pattern here would let any
  path ending `.png` reach a fetch of somebody else's choosing — the open-
  redirect shape § Sharing a result spends three separate checks preventing.
*/
const MARK = /^\/og\/mark\/(\d{7,8})\.png$/;
const PATENT = /^\/og\/patent\/([A-Za-z]{0,2}\d{1,11})\.png$/;

const picture = (png: Uint8Array): Response =>
  new Response(png as BodyInit, {
    headers: {
      "content-type": "image/png",
      "cache-control": CACHE,
      // The bytes are composed here, so nothing downstream should sniff them
      // into some other type.
      "x-content-type-options": "nosniff",
    },
  });

/*
  A REDIRECT, NOT A COPY. Serving the fallback's bytes would mean the worker
  reading its own static asset, and every scraper worth supporting follows a
  302 for an image. It is deliberately NOT cached for a week: the reason a card
  is missing is usually that a source could not be reached, and that is worth
  retrying sooner than the picture itself would be.
*/
const fallback = (): Response =>
  new Response(null, {
    status: 302,
    headers: { location: FALLBACK, "cache-control": "public, max-age=300" },
  });

/**
 * The response for an og-image path, or `undefined` when the request is not
 * one — in which case the router handles it as usual.
 */
export async function serveOgImage(request: Request): Promise<Response | undefined> {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;

  let path: string;
  try {
    path = new URL(request.url).pathname;
  } catch {
    return undefined;
  }
  if (!path.startsWith("/og/")) return undefined;

  const mark = MARK.exec(path);
  const patent = mark ? null : PATENT.exec(path);
  if (!mark && !patent) return undefined;

  try {
    const { markCard, patentCard } = await import("@/services/og/record-card.server");
    const png = mark ? await markCard(mark[1]!) : await patentCard(patent![1]!);
    return png ? picture(png) : fallback();
  } catch (error) {
    // A card is a nicety; nothing about it may take down the page it belongs
    // to, and the reader must still get a picture.
    console.error("og image failed", error);
    return fallback();
  }
}
