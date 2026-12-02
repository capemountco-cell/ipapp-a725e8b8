/**
 * A federal intellectual-property case, by CourtListener court and docket id.
 * The slug, when present, is never trusted — the ids resolve the case and the
 * canonical link names the right spelling. See `components/prop/CasePages.tsx`.
 */
import { createFileRoute } from "@tanstack/react-router";
import { CourtCaseView, courtHead, courtHeaders, courtLoader } from "@/components/prop/CasePages";

export const Route = createFileRoute("/case/$court/$docket_/$slug")({
  loader: courtLoader,
  head: courtHead,
  headers: courtHeaders,
  component: Page,
});

function Page() {
  const { docket } = Route.useParams();
  return <CourtCaseView docket={docket} loaded={Route.useLoaderData()} />;
}
