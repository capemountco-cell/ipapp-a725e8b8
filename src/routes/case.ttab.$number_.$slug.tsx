/**
 * A Trademark Trial and Appeal Board opposition or cancellation, by its own
 * number. The slug, when present, is never trusted — the number resolves the
 * proceeding and the canonical link names the right spelling. See
 * `components/prop/CasePages.tsx`.
 */
import { createFileRoute } from "@tanstack/react-router";
import { BoardCaseView, boardHead, boardHeaders, boardLoader } from "@/components/prop/CasePages";

export const Route = createFileRoute("/case/ttab/$number_/$slug")({
  loader: boardLoader,
  head: boardHead,
  headers: boardHeaders,
  component: Page,
});

function Page() {
  const { number } = Route.useParams();
  return <BoardCaseView number={number} loaded={Route.useLoaderData()} />;
}
