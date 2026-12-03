import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { resolveOriginAndPath } from "@/services/og/origin";
import { isIndexable, jsonLd, ownsCanonical, website } from "@/services/seo/policy";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          That page isn&apos;t part of Bird. Start a new search to research an entity.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            /*
              Hand-rolled rather than `<Button>`: these render from the error
              boundary, which has to work when the app around it did not. The
              classes are the `default` variant's, kept in step by hand.
            */
            className="inline-flex items-center justify-center rounded-md border border-border-strong bg-gradient-to-b from-control to-control-edge px-4 py-2 text-sm font-medium text-foreground shadow-control transition-colors hover:from-control-edge hover:to-control-edge"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn&apos;t load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Bird hit an unexpected error rendering this screen. Try again, or head back to search.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            /*
              Hand-rolled rather than `<Button>`: these render from the error
              boundary, which has to work when the app around it did not. The
              classes are the `default` variant's, kept in step by hand.
            */
            className="inline-flex items-center justify-center rounded-md border border-border-strong bg-gradient-to-b from-control to-control-edge px-4 py-2 text-sm font-medium text-foreground shadow-control transition-colors hover:from-control-edge hover:to-control-edge"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

const TITLE = "Bird — research and quantify intellectual property";
const DESCRIPTION =
  "Search a company, brand, product, trademark or patent and get a normalized, quantified IP profile where every number is traceable to the records behind it.";

/**
 * THE ORIGIN COMES FROM THE REQUEST, NOT FROM A BUILD.
 *
 * Crawlers do not execute JavaScript and none of the clients this product is
 * actually shared in — iMessage, WhatsApp, Slack — will resolve a RELATIVE
 * `og:image`. This file used to say the opposite: that without `VITE_SITE_URL`
 * the tags "fall back to root-relative paths, which most — but not all —
 * crawlers resolve". Measured on the deployment, every shared link previewed
 * with no image at all.
 *
 * And `VITE_SITE_URL` was a setting nobody could set: `VITE_` values are
 * substituted at BUILD time and Lovable supplies configuration as RUNTIME
 * secrets, so it resolved to an empty string on a deployment that looked
 * correctly configured — § Supabase's oldest defect, arriving at the link
 * previews. `requestOrigin()` reads the host the request actually arrived at,
 * so nothing has to be configured and nothing can silently go stale.
 */
const absolute = (origin: string, path: string) => `${origin}${path}`;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  /*
    SSR IS THE ONLY RENDER A CRAWLER SEES, so the origin is resolved there — and
    on the client `window.location.origin` is the same answer without a request.
    The `.server` module is imported dynamically because this file is
    client-reachable and a static import would pull the request API into the
    browser bundle.
  */
  loader: async ({ location }): Promise<{ origin: string; path: string; indexable: boolean }> => {
    const { origin, path } = await resolveOriginAndPath();
    const search = (location?.search ?? {}) as Record<string, unknown>;
    const hasQuery = search["q"] !== undefined && search["q"] !== "";
    return { origin, path, indexable: isIndexable(path, hasQuery) };
  },

  head: ({ loaderData }) => {
    const origin = loaderData?.origin ?? "";
    const image = origin ? absolute(origin, "/og.png") : "/og.png";

    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: TITLE },
        { name: "description", content: DESCRIPTION },
        { name: "author", content: "Bird" },

        { name: "apple-mobile-web-app-title", content: "Bird" },

        { property: "og:site_name", content: "Bird" },
        { property: "og:title", content: TITLE },
        { property: "og:description", content: DESCRIPTION },
        { property: "og:type", content: "website" },
        { property: "og:locale", content: "en" },
        /*
        THE PAGE'S OWN ADDRESS, NOT THE SITE'S. This used to be the bare origin
        when it appeared at all, so every shared record advertised the front
        door as its canonical URL. It is the SSR path because SSR is the render
        a scraper reads; a later client navigation cannot reach a crawler and
        has no card to correct.
      */
        ...(origin ? [{ property: "og:url", content: `${origin}${loaderData?.path ?? "/"}` }] : []),
        { property: "og:image", content: image },
        { property: "og:image:type", content: "image/png" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        {
          property: "og:image:alt",
          content: "Bird — research and quantify intellectual property",
        },

        // summary_large_image requires an image; without one the card renders bare.
        /*
          A SEARCH RESULT, A SESSION OR A PORTFOLIO SHELL IS NOT A PAGE TO
          OFFER AN INDEX. `isIndexable` holds the list; a route that knows more
          — a record that was not found — sets its own `robots`, which replaces
          this one because meta is de-duplicated by name.
        */
        ...(loaderData && !loaderData.indexable
          ? [{ name: "robots", content: "noindex, follow" }]
          : []),

        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: TITLE },
        { name: "twitter:description", content: DESCRIPTION },
        { name: "twitter:image", content: image },
        {
          name: "twitter:image:alt",
          content: "Bird — research and quantify intellectual property",
        },
      ],
      /*
        THE SITE'S NAME, AS DATA. Google takes the name it prints above a result
        from `WebSite` structured data before it guesses from the title.
      */
      scripts: origin ? [{ type: "application/ld+json", children: jsonLd(website(origin)) }] : [],
      links: [
        /*
          ONE ADDRESS PER PAGE. The query string is dropped, so `/register?x=1`
          is not a second copy of `/register`. A record page states its own,
          with its slug, so the root leaves `/mark/` and `/case/` alone rather
          than emit a second, conflicting canonical — which it did, on the
          first deploy of the case pages.
        */
        ...(origin && loaderData?.indexable && !ownsCanonical(loaderData.path)
          ? [{ rel: "canonical", href: `${origin}${loaderData.path}` }]
          : []),
        { rel: "stylesheet", href: appCss },
        /*
          THE TWO FACES, AND THE PRECONNECTS THAT MAKE THEM ARRIVE IN TIME.
          A webfont blocks first paint on a cold cache unless the browser is
          told where it is going a round trip early; `gstatic` needs the
          crossorigin flag because the font files themselves are CORS requests
          and a preconnect without it opens a connection the fetch cannot use.
        */
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Hanken+Grotesk:wght@400;500;600&display=swap",
        },
        // SVG first for browsers that support it; .ico is the universal fallback.
        { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
        { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
        { rel: "manifest", href: "/site.webmanifest" },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        {/*
          Both theme-colors are written here rather than through `head.meta`:
          route meta is deduplicated by `name`, which collapses the two
          media-scoped tags into one and leaves light-mode browsers wearing the
          dark chrome colour.
        */}
        <meta name="theme-color" content="#0f1318" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0f1318" media="(prefers-color-scheme: dark)" />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {/*
        Required for the same reason. Every `toast()` in the app renders through
        this one mount, and without it they fail silently — the call succeeds,
        nothing appears. That took Share with it: the handler copies the share
        URL to the clipboard and then relies on the toast to tell the user the
        link exists, so the whole action looked like a no-op.
      */}
      {/*
        Bottom-anchored: the default centre placement dropped the toast across
        the metric cards, hiding the numbers the action had just changed.
      */}
      <Toaster position="bottom-center" />
    </QueryClientProvider>
  );
}
