import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  /*
    RETURNING TO A TAB IS NOT A REQUEST TO RE-RUN A SEARCH.

    React Query refetches on window focus by default, and every search hook
    here carries a one-minute `staleTime` — so leaving Bird open for three
    minutes and coming back re-ran the whole landscape, with the progress band
    and "Resolving …" appearing over an answer that was already on the screen.

    NOTHING ON A REGISTER MOVES THAT FAST. USPTO publishes daily and the index
    Bird reads refreshes daily, so a search re-run three minutes later returns
    the same records — it spends a metered call and a rate-limited page walk to
    redraw what was there. A one-minute `staleTime` was claiming a freshness
    the source does not have.

    The product already has both halves of the honest answer to "has this
    changed?". A profile carries "Verified N ago" and a Refresh control, which
    is a re-check somebody ASKED for; and § Watching a record is how a reader
    hears about a change they did not stay to watch. An automatic refetch is a
    third mechanism that answers neither question and makes the timestamp jump
    while nobody is looking.

    `refetchOnReconnect` is left alone deliberately: a request that failed
    because the network was gone SHOULD retry when it comes back. That is
    recovering from a failure, not re-running a success.
  */
  const queryClient = new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false } },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
