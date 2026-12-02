/**
 * `/mark/{serial}/{slug}` — the canonical address of a US mark, with its words
 * in it (`/mark/87392677/mania`), the way Justia and every register mirror that
 * ranks puts them. The serial resolves the record; the slug is never trusted
 * and a wrong one still renders the same page, whose canonical link names the
 * right spelling. See `services/seo/policy.ts`.
 */
import { createFileRoute } from "@tanstack/react-router";
import { MarkPage, markHead, markHeaders, markLoader } from "@/components/prop/MarkRecordPage";

export const Route = createFileRoute("/mark/$serial_/$slug")({
  loader: markLoader,
  head: markHead,
  headers: markHeaders,
  component: Page,
});

function Page() {
  const { serial } = Route.useParams();
  return <MarkPage serial={serial} loaded={Route.useLoaderData()} />;
}
