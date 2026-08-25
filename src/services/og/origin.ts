/**
 * The origin this page is being served from, for the absolute URLs a link
 * preview needs.
 *
 * WHY IT IS RESOLVED PER ROUTE RATHER THAN ONCE AT THE ROOT. A child route's
 * `head` receives its own `loaderData` and a `matches` array — and the matches
 * carry no loader data at all, which was measured rather than assumed: every
 * entry came back `{ id: "__root__", loaderData: undefined }`. So a route that
 * needs the origin resolves it in its own loader, which costs nothing: on the
 * server it reads a header off the request already in hand, and in the browser
 * it is `window.location.origin`.
 *
 * See `__root.tsx` for why the origin comes from the request and not from a
 * build-time setting at all.
 */

/**
 * SSR is the only render a crawler ever sees, so that is where the request is
 * read. The `.server` module is imported dynamically because this one is
 * client-reachable and a static import would pull the request API into the
 * browser bundle — § Live sources rule 2, which is about credentials but whose
 * mechanism is exactly this.
 */
export async function resolveOrigin(): Promise<string> {
  if (!import.meta.env.SSR) {
    return typeof window === "undefined" ? "" : window.location.origin;
  }
  const { requestOrigin } = await import("@/services/site-origin.server");
  return requestOrigin();
}

/**
 * The origin AND the path being rendered, for a route that emits `og:url`.
 *
 * BOTH COME FROM THE `.server` MODULE, and that is the framework's rule rather
 * than a preference: a client-reachable file may not import
 * `@tanstack/react-start/server` even dynamically, even behind an
 * `import.meta.env.SSR` guard. `__root.tsx` did exactly that and the landing
 * page died with "Import denied in client environment" — an error overlay over
 * the whole app, from a line that only ever runs on the server.
 */
export async function resolveOriginAndPath(): Promise<{ origin: string; path: string }> {
  if (!import.meta.env.SSR) {
    return {
      origin: typeof window === "undefined" ? "" : window.location.origin,
      path: typeof window === "undefined" ? "/" : window.location.pathname,
    };
  }
  const { requestOrigin, requestPath } = await import("@/services/site-origin.server");
  return { origin: requestOrigin(), path: requestPath() };
}

/**
 * An absolute card URL, or `undefined` when there is no origin to build one
 * from. Never a relative one: a relative `og:image` is what every client this
 * product is shared in refuses, so returning one would quietly restore the bug
 * instead of falling back to the root's own card.
 */
export function cardUrl(origin: string | undefined, path: string): string | undefined {
  return origin ? `${origin}${path}` : undefined;
}
