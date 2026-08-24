/**
 * A short link, resolved.
 *
 * `/s/k7m2xq` is a code and nothing else — it carries no entity id, no serial
 * and no query, so a link passed to somebody says nothing about what it opens
 * until they open it. That is the same reasoning the old share token had, kept.
 *
 * IT RESOLVES ON THE SERVER, AND THAT IS WHAT MAKES THE LINK PREVIEW RIGHT.
 * It used to resolve in the BROWSER and navigate — correct for a person, and
 * invisible to everything else. A link scraper (iMessage, Slack, WhatsApp,
 * Twitter) fetches the URL once and reads the HTML; it does not run the page's
 * JavaScript. So every short link prop has ever minted previewed as the ROOT
 * site card — "prop — research and quantify intellectual property" — whatever
 * it actually pointed at. Measured on the deployed app: `/s/fyqmqp` answered
 * `200` carrying the landing page's own `og:title`.
 *
 * A loader that throws `redirect` makes the server answer 3xx instead, which
 * every scraper follows, so the card comes from the DESTINATION. It is also
 * simply faster for a person: no round trip after the page has already drawn,
 * and no "Opening the shared link…" in between.
 *
 * WHAT IT REDIRECTS TO IS ALWAYS A RELATIVE PATH, and that is checked on the
 * way out as well as on the way in — `resolveShareLink` re-tests every row it
 * reads. A code that could carry an absolute URL would make prop's own domain
 * an open redirect, a link wearing prop's name that lands somewhere else, which
 * is the one thing a shortener must never become. `replace` rather than a push,
 * so the recipient's back button leaves the site they came from rather than
 * bouncing off the resolver.
 */
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import { Panel } from "@/components/prop/primitives";
import { resolveShareLink } from "@/services/share/links";

export const Route = createFileRoute("/s/$code")({
  loader: async ({ params }) => {
    const path = await resolveShareLink({ data: params.code });
    /*
      A code that resolves to nothing falls through to the component, which says
      so and offers a search. Never a redirect to `/` — silently landing
      somebody on the landing page after they opened a link is prop pretending
      the link worked.
    */
    if (path) throw redirect({ href: path, replace: true });
    return null;
  },
  head: () => ({
    meta: [
      { title: "That link did not resolve — prop" },
      // A share link is passed to someone who is meant to open it, not found in
      // a search result. This head is only ever seen when the code is unknown:
      // a good one redirects before any of it is rendered.
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ShortLinkPage,
});

function ShortLinkPage() {
  return (
    <AppShell>
      <div className="mx-auto w-full max-w-sm">
        <h1 className="display text-2xl text-foreground">That link did not resolve</h1>
        <Panel className="mt-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            No shared link exists for this code. It may have been mistyped — the codes avoid the
            letters i, l, o and u for exactly that reason — or it may never have been created.
          </p>
          <Link to="/" className="link mt-3 inline-block text-sm">
            Search the register instead
          </Link>
        </Panel>
      </div>
    </AppShell>
  );
}
