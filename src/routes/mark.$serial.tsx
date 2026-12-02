/**
 * One trademark record, at its own address. The page lives in
 * `components/prop/MarkRecordPage.tsx` because two addresses render it: this
 * one, which every link and share inside Bird uses, and `/mark/{serial}/{slug}`,
 * the canonical one a search engine is told about. Both resolve on the serial.
 */
import { createFileRoute } from "@tanstack/react-router";
import { MarkPage, markHead, markHeaders, markLoader } from "@/components/prop/MarkRecordPage";

export const Route = createFileRoute("/mark/$serial")({
  loader: markLoader,
  head: markHead,
  headers: markHeaders,
  component: Page,
});

function Page() {
  const { serial } = Route.useParams();
  return <MarkPage serial={serial} loaded={Route.useLoaderData()} />;
}
