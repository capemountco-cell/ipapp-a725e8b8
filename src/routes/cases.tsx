/**
 * `/cases` — recent federal intellectual-property lawsuits.
 *
 * The hub a reader and a crawler enter the case pages through. Loaded on the
 * server from Bird's copy of CourtListener's dockets (`prop_court_cases`),
 * which this load also refreshes when it is due — see `court-cases.server.ts`
 * for why a free allowance of 125 requests a day forces a copy.
 *
 * It lists what the dockets RECORD: caption, court, date, nature of suit. It
 * never ranks a case by importance, says who is likely to win, or summarises a
 * complaint. Board proceedings are not listed here — TTABVUE has no way to ask
 * for "filed recently" — and are reached from each mark's own record instead.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import { Panel } from "@/components/prop/primitives";
import { getRecentCases } from "@/services/live/cases";
import {
  type CourtCase,
  SUIT_LABEL,
  type SuitKind,
  courtCasePath,
} from "@/services/live/court-cases";
import { SITE_NAME, longDate } from "@/services/seo/policy";

export const Route = createFileRoute("/cases")({
  loader: async () => ({ recent: await getRecentCases() }),

  head: ({ loaderData }) => {
    const n = loaderData?.recent.cases?.length ?? 0;
    const title = "Recent Trademark, Patent and Copyright Lawsuits";
    const description = n
      ? `${n} federal intellectual-property cases filed in the last thirty days — trademark, patent and copyright — with each party's US trademark record.`
      : "Recent federal trademark, patent and copyright lawsuits, with each party's US trademark record.";
    return {
      meta: [
        { title: `${title} · ${SITE_NAME}` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(n ? [] : [{ name: "robots", content: "noindex, follow" }]),
      ],
    };
  },

  // An hour at the edge: the copy refreshes every six hours at most.
  headers: ({ loaderData }) =>
    loaderData?.recent.cases?.length
      ? { "cache-control": "public, max-age=300, s-maxage=3600" }
      : { "cache-control": "no-store" },

  component: CasesPage,
});

const ORDER: SuitKind[] = ["trademark", "patent", "copyright"];

function CasesPage() {
  const { recent } = Route.useLoaderData();
  const cases = recent.cases;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl">
        <p className="label-eyebrow">IP litigation</p>
        <h1 className="mt-1 text-pretty text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
          Recent federal IP lawsuits
        </h1>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
          Trademark, patent and copyright cases filed in US federal courts since{" "}
          {longDate(recent.since)}, newest first. Each opens the docket's parties and their US
          trademark records. Trademark Board oppositions and cancellations open from each mark's own
          record.
        </p>

        {cases === null ? (
          <Panel className="mt-5">
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              Federal court dockets could not be reached just now, so nothing was checked — a gap,
              not a finding that no case was filed. Reloading later may be enough.
            </p>
            <Link to="/" className="link mt-3 inline-block text-sm">
              Start a new search
            </Link>
          </Panel>
        ) : cases.length === 0 ? (
          <Panel className="mt-5">
            <p className="text-sm text-muted-foreground">
              No federal IP case filed since {longDate(recent.since)} is held yet.
            </p>
          </Panel>
        ) : (
          ORDER.map((kind) => {
            const group = cases.filter((c) => c.kind === kind);
            return group.length ? <Group key={kind} kind={kind} cases={group} /> : null;
          })
        )}

        <p className="mt-6 text-pretty text-[11px] leading-relaxed text-muted-foreground">
          From CourtListener's archive of federal court dockets. A case being filed says nothing
          about whether any claim in it has merit or will succeed.
        </p>
      </div>
    </AppShell>
  );
}

function Group({ kind, cases }: { kind: SuitKind; cases: CourtCase[] }) {
  return (
    <section className="mt-6">
      <h2 className="label-eyebrow">
        {SUIT_LABEL[kind]} · {cases.length}
      </h2>
      <Panel className="mt-2 p-0 sm:p-0">
        <ul className="divide-y divide-border">
          {cases.map((c) => (
            <li key={c.docketId} className="px-5 py-3">
              <a
                href={courtCasePath(c)}
                className="block text-pretty text-sm font-medium leading-snug text-foreground hover:underline"
              >
                {c.caseName}
              </a>
              <p className="num mt-0.5 text-xs text-muted-foreground">
                {[
                  c.courtCitation ?? c.courtName,
                  c.filed ? `filed ${longDate(c.filed)}` : undefined,
                  c.docketNumber,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}
