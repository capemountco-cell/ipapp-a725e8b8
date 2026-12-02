/**
 * `/owner/{slug}` — every US mark whose recorded owner reads one spelling.
 *
 * Loaded on the server from the register spine, so a crawler walking from a
 * record to the rest of its portfolio sees the whole list in the HTML and costs
 * no metered request. See `services/live/owner-marks.ts` for what the page is
 * and, more importantly, what it is not: a spelling, never a resolved company.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import { Panel, StatusPill } from "@/components/prop/primitives";
import { StatusBar } from "@/components/prop/StatusBar";
import { bucketForStatus } from "@/services/normalize";
import { getOwnerMarks, type OwnerMarksResult } from "@/services/live/owner-marks";
import { SITE_NAME, clip, longDate, markPath } from "@/services/seo/policy";
import type { StatusBucket } from "@/domain/types";

export const Route = createFileRoute("/owner/$slug")({
  loader: async ({ params }) => ({ result: await getOwnerMarks({ data: params.slug }) }),

  head: ({ params, loaderData }) => {
    const result = loaderData?.result;
    const found = result?.outcome === "found" && result.owner;
    const n = result?.marks.length ?? 0;
    const count = `${result?.truncated ? `${n.toLocaleString("en-US")}+` : n.toLocaleString("en-US")} US mark${n === 1 ? "" : "s"}`;

    /*
      THE TITLE PEOPLE TYPE — "Nike trademarks" — with the count beside it.
      The description names a few of the marks, which is the text that makes
      one owner's page different from the next.
    */
    const title = found ? `${result.owner} Trademarks · ${count}` : `Recorded owner ${params.slug}`;
    const sample = found
      ? result.marks
          .slice(0, 4)
          .map((m) => m.words)
          .join(", ")
      : "";
    const description = found
      ? clip(
          `${count} on the USPTO register whose recorded owner reads ${result.owner}, including ${sample}. Status, filing dates and classes for each.`,
          160,
        )
      : "US trademarks by recorded owner, from USPTO's own bulk register data.";

    return {
      meta: [
        { title: `${title} · ${SITE_NAME}` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        // An owner Bird could not read, or one holding nothing, is not a page.
        ...(found ? [] : [{ name: "robots", content: "noindex, follow" }]),
      ],
    };
  },

  // Cached at the edge only when it found something; see `src/server.ts`.
  headers: ({ loaderData }) =>
    loaderData?.result.outcome === "found"
      ? { "cache-control": "public, max-age=300, s-maxage=21600" }
      : { "cache-control": "no-store" },

  component: OwnerPage,
});

const NOTE: Record<"absent" | "unavailable", string> = {
  absent:
    "Bird's copy of the USPTO register holds no mark whose recorded owner reads this spelling. Other spellings of the same company are not folded in — a search finds them.",
  unavailable:
    "Bird could not read its copy of the register just now, so nothing was checked — a gap, not a finding about this owner. Reloading may be enough.",
};

function OwnerPage() {
  const { result } = Route.useLoaderData();
  const { slug } = Route.useParams();

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl">
        <p className="label-eyebrow">Recorded owner</p>
        <h1 className="display mt-1 text-pretty text-2xl leading-tight text-foreground sm:text-3xl">
          {result.owner ?? <span className="text-muted-foreground">{slug}</span>}
        </h1>

        {result.outcome === "found" ? <Found result={result} /> : null}

        {result.outcome !== "found" ? (
          <Panel className="mt-5">
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              {NOTE[result.outcome]}
            </p>
            <Link to="/" className="link mt-3 inline-block text-sm">
              Start a new search
            </Link>
          </Panel>
        ) : null}
      </div>
    </AppShell>
  );
}

function Found({ result }: { result: OwnerMarksResult }) {
  const counts: Record<StatusBucket, number> = {
    active: 0,
    pending: 0,
    inactive: 0,
    undetermined: 0,
  };
  for (const mark of result.marks) counts[bucketForStatus(mark.status)] += 1;
  const n = result.marks.length;

  return (
    <>
      <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
        {result.truncated
          ? `The first ${n.toLocaleString("en-US")} US marks Bird read whose recorded owner reads this spelling — the register holds more.`
          : `${n.toLocaleString("en-US")} US mark${n === 1 ? "" : "s"} whose recorded owner reads this spelling.`}
      </p>

      <Panel className="mt-5">
        <StatusBar counts={counts} total={n} />
      </Panel>

      <Panel className="mt-4 p-0 sm:p-0">
        <ul className="divide-y divide-border">
          {result.marks.map((mark) => (
            <li key={mark.serial} className="flex items-start justify-between gap-3 px-5 py-3.5">
              <div className="min-w-0">
                {/*
                  THE CANONICAL ADDRESS, so the link a crawler follows is the
                  one the record page names as its own.
                */}
                <a
                  href={markPath(mark.serial, mark.words)}
                  className="display block text-pretty text-base leading-snug text-foreground hover:underline"
                >
                  {mark.words}
                </a>
                <p className="num mt-0.5 text-xs text-muted-foreground">
                  serial {mark.serial}
                  {longDate(mark.filingDate) ? ` · filed ${longDate(mark.filingDate)}` : ""}
                  {mark.classes.length
                    ? ` · class${mark.classes.length > 1 ? "es" : ""} ${mark.classes.join(", ")}`
                    : ""}
                </p>
              </div>
              <StatusPill status={mark.status} className="shrink-0" />
            </li>
          ))}
        </ul>
      </Panel>

      {/*
        THE RESOLUTION IS OFFERED, NEVER ASSERTED. This page is one spelling;
        whether "APPLE INC." and "Apple Computer, Inc." are one company is what
        entity resolution answers, across both registers.
      */}
      <Link
        to="/"
        search={{ q: result.owner ?? "" }}
        className="focus-ring spring-snappy mt-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 shadow-panel transition-[border-color,transform] hover:border-border-strong active:scale-[0.995]"
      >
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">
            Research {result.owner} across both registers
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
            Other spellings of the company, its patents, and a quantified profile.
          </span>
        </span>
        <span aria-hidden className="shrink-0 text-muted-foreground">
          →
        </span>
      </Link>

      <p className="mt-6 text-pretty text-[11px] leading-relaxed text-muted-foreground">
        From Bird's copy of USPTO's bulk trademark data
        {result.retrievedAt ? `, oldest row retrieved ${longDate(result.retrievedAt)}` : ""}. Each
        mark opens its live register record. Spelling is matched ignoring case and punctuation only;
        a recorded owner is what the register shows, not a finding about who owns a right.
      </p>
    </>
  );
}
