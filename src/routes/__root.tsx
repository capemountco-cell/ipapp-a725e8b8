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

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          That page isn&apos;t part of prop. Start a new search to research an entity.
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
          prop hit an unexpected error rendering this screen. Try again, or head back to search.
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

const TITLE = "prop — research and quantify intellectual property";
const DESCRIPTION =
  "Search a company, brand, product, trademark or patent and get a normalized, quantified IP profile where every number is traceable to the records behind it.";

/**
 * Crawlers do not execute JavaScript and several (X/Twitter, LinkedIn) require
 * an ABSOLUTE og:image URL. The deploy origin is not known at build time, so
 * set VITE_SITE_URL (no trailing slash) in the deployment environment to emit
 * absolute URLs. Without it these fall back to root-relative paths, which most
 * — but not all — crawlers resolve. See README § Brand assets.
 */
// Dot access, not brackets: Vite only substitutes the dotted form, so the
// bracketed one shipped the literal name instead of the origin and every
// absolute og:image URL fell back to a root-relative path. See
// `src/vite-env.d.ts`.
const SITE_URL = (import.meta.env.VITE_SITE_URL ?? "").replace(/\/$/, "");
const absolute = (path: string) => `${SITE_URL}${path}`;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "author", content: "prop" },

      { name: "apple-mobile-web-app-title", content: "prop" },

      { property: "og:site_name", content: "prop" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "en" },
      ...(SITE_URL ? [{ property: "og:url", content: SITE_URL }] : []),
      { property: "og:image", content: absolute("/og.png") },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "prop — research and quantify intellectual property",
      },

      // summary_large_image requires an image; without one the card renders bare.
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
      { name: "twitter:image", content: absolute("/og.png") },
      {
        name: "twitter:image:alt",
        content: "prop — research and quantify intellectual property",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // SVG first for browsers that support it; .ico is the universal fallback.
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/*
          Both theme-colors are written here rather than through `head.meta`:
          route meta is deduplicated by `name`, which collapses the two
          media-scoped tags into one and leaves light-mode browsers wearing the
          dark chrome colour.
        */}
        <meta name="theme-color" content="#f7f6f3" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0d0f15" media="(prefers-color-scheme: dark)" />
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
