/**
 * A short link, resolved.
 *
 * `/s/k7m2xq` is a code and nothing else — it carries no entity id, no serial
 * and no query, so a link passed to somebody says nothing about what it opens
 * until they open it. That is the same reasoning the old share token had, kept.
 *
 * WHAT IT REDIRECTS TO IS ALWAYS A RELATIVE PATH, and that is checked on the
 * way out as well as on the way in. A code that could carry an absolute URL
 * would make prop's own domain an open redirect — a link wearing prop's name
 * that lands somewhere else — which is the one thing a shortener must never
 * become. `replace` rather than a push, so the recipient's back button leaves
 * the site they came from rather than bouncing off the resolver.
 */
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/prop/AppShell";
import { Panel, PendingBar } from "@/components/prop/primitives";
import { Link } from "@tanstack/react-router";
import { resolveShareLink } from "@/services/share/links";

export const Route = createFileRoute("/s/$code")({
  head: () => ({
    meta: [
      { title: "Opening a shared link — prop" },
      // A share link is passed to someone who is meant to open it, not found in
      // a search result.
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ShortLinkPage,
});

function ShortLinkPage() {
  const { code } = Route.useParams();
  const navigate = useNavigate();

  const { data: path, isPending } = useQuery<string | null>({
    queryKey: ["share-link", code],
    queryFn: () => resolveShareLink({ data: code }),
    // A code never changes what it points at, so re-asking bills a round trip
    // for an answer that cannot have moved.
    staleTime: Infinity,
    retry: 1,
  });

  useEffect(() => {
    if (path) void navigate({ href: path, replace: true });
  }, [path, navigate]);

  if (isPending || path) {
    return (
      <AppShell>
        <div className="mx-auto w-full max-w-sm">
          <PendingBar label="Opening the shared link…" />
        </div>
      </AppShell>
    );
  }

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
