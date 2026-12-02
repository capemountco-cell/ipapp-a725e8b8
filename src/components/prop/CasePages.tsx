/**
 * The litigation pages: one Trademark Trial and Appeal Board proceeding at
 * `/case/ttab/{number}`, one federal IP lawsuit at `/case/{court}/{docket}`.
 *
 * Both load on the SERVER, so a crawler and a link preview see the caption,
 * the parties and every mark in the HTML — the same reason `/mark/$serial`
 * does. Both carry the same three things and nothing more:
 *
 *   - what the tribunal RECORDS — caption, number, dates, status, parties with
 *     the roles it gave them, and (for the Board) its own docket lines;
 *   - each party's US trademark record, linked to its record and owner pages;
 *   - a caveat that is never empty, because a filing is not an outcome.
 *
 * Nothing here says who is right, who will win, or what anybody alleged. The
 * pleadings are never opened. § Out of scope, and § Language for the parties:
 * a recorded party is not a finding about who owns a right.
 */
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AppShell } from "@/components/prop/AppShell";
import { Panel } from "@/components/prop/primitives";
import { ShareButton } from "@/components/prop/ShareButton";
import {
  type BoardCasePage as BoardData,
  type CourtCasePage as CourtData,
  type PartyPortfolio,
  getBoardCase,
  getCourtCase,
} from "@/services/live/cases";
import {
  CASE_LIMITS,
  SUIT_LABEL,
  caseDescription,
  caseTitle,
  courtCasePath,
  orderedParties,
} from "@/services/live/court-cases";
import {
  BOARD_LIMITS,
  type BoardCase,
  boardCaption,
  boardCasePath,
  boardDescription,
  boardPending,
  boardTitle,
} from "@/services/live/ttab-proceeding";
import { resolveOrigin } from "@/services/og/origin";
import { SITE_NAME, breadcrumbs, clip, jsonLd, longDate, markPath } from "@/services/seo/policy";

const day = (iso: string) => longDate(iso) ?? iso;

/* ---------- shared head plumbing ---------- */

interface HeadParts {
  title: string;
  description: string;
  found: boolean;
  canonical?: string | undefined;
  origin: string;
  trail: Array<{ name: string; path: string }>;
}

function caseHead(parts: HeadParts) {
  const description = clip(parts.description, 160);
  return {
    meta: [
      { title: `${parts.title} · ${SITE_NAME}` },
      { name: "description", content: description },
      { property: "og:title", content: parts.title },
      { property: "og:description", content: description },
      // A case Bird could not read is a sentence about a lookup, not a page.
      ...(parts.found ? [] : [{ name: "robots", content: "noindex, follow" }]),
    ],
    links: parts.found && parts.canonical ? [{ rel: "canonical", href: parts.canonical }] : [],
    scripts:
      parts.found && parts.origin
        ? [
            {
              type: "application/ld+json",
              children: jsonLd(breadcrumbs(parts.origin, parts.trail)),
            },
          ]
        : [],
  };
}

/*
  A FOUND CASE IS CACHED AT THE EDGE FOR SIX HOURS, the rule a record page
  follows: the Board and the courts docket by the day, and a crawl must not
  spend a request per visit. Anything not found is `no-store`.
*/
const cacheFor = (found: boolean) =>
  found
    ? { "cache-control": "public, max-age=300, s-maxage=21600" }
    : { "cache-control": "no-store" };

/* ---------- the Board ---------- */

export const boardLoader = async ({ params }: { params: { number: string } }) => ({
  page: await getBoardCase({ data: params.number }),
  origin: await resolveOrigin(),
});

export type BoardLoaderData = Awaited<ReturnType<typeof boardLoader>>;

export function boardHead({
  params,
  loaderData,
}: {
  params: { number: string };
  loaderData?: BoardLoaderData | undefined;
}) {
  const result = loaderData?.page.result;
  const origin = loaderData?.origin ?? "";
  if (result?.outcome !== "found") {
    return caseHead({
      title: `Trademark Board proceeding ${params.number}`,
      description: "A Trademark Trial and Appeal Board proceeding as the Board records it.",
      found: false,
      origin,
      trail: [],
    });
  }
  const path = boardCasePath(result);
  return caseHead({
    title: boardTitle(result),
    description: boardDescription(result, day),
    found: true,
    canonical: origin ? `${origin}${path}` : undefined,
    origin,
    trail: [
      { name: SITE_NAME, path: "/" },
      { name: "IP litigation", path: "/cases" },
      { name: boardCaption(result) ?? `No. ${result.number}`, path },
    ],
  });
}

export const boardHeaders = ({ loaderData }: { loaderData?: BoardLoaderData | undefined }) =>
  cacheFor(loaderData?.page.result.outcome === "found");

const BOARD_NOTE = {
  absent:
    "The Trademark Trial and Appeal Board holds no opposition or cancellation under this number. That is the Board answering, not a failed request — the number may be mistyped.",
  unavailable:
    "The Board's docket could not be read just now, so nothing was checked — a gap, not a finding about this proceeding. Reloading may be enough.",
} as const;

export function BoardCaseView({ number, loaded }: { number: string; loaded: BoardLoaderData }) {
  const { result, portfolios } = loaded.page;
  if (result.outcome !== "found") {
    return (
      <Shell eyebrow="Trademark Board proceeding" title={<span className="num">{number}</span>}>
        <Missing note={BOARD_NOTE[result.outcome]} />
      </Shell>
    );
  }
  return (
    <Shell
      eyebrow={`Trademark ${result.kind === "opposition" ? "opposition" : "cancellation"} · No. ${result.number}`}
      title={boardCaption(result) ?? `Proceeding ${result.number}`}
      share={boardCasePath(result)}
    >
      <Facts
        rows={[
          ["Tribunal", "US Trademark Trial and Appeal Board"],
          ["Filed", result.filed ? day(result.filed) : undefined],
          [
            "Board status",
            result.status
              ? `${result.status}${result.statusDate ? ` · as of ${day(result.statusDate)}` : ""}`
              : undefined,
          ],
        ]}
      />
      <BoardSides c={result} portfolios={portfolios} />
      <BoardDocket c={result} />
      <Limits lines={BOARD_LIMITS} source="the Trademark Trial and Appeal Board's TTABVUE docket" />
    </Shell>
  );
}

const SIDE_HEAD = {
  opposition: { plaintiff: "Opposer", defendant: "Applicant" },
  cancellation: { plaintiff: "Petitioner", defendant: "Registrant" },
} as const;

function BoardSides({ c, portfolios }: { c: BoardCase; portfolios: PartyPortfolio[] }) {
  const sides = (["plaintiff", "defendant"] as const).map((role) => ({
    role,
    parties: c.parties.filter((p) => p.role === role),
  }));
  return (
    <>
      {sides.map(({ role, parties }) =>
        parties.length ? (
          <section key={role} className="mt-6">
            <h2 className="label-eyebrow">
              {SIDE_HEAD[c.kind][role]}
              {role === "plaintiff" ? " · marks pleaded" : " · marks in issue"}
            </h2>
            {parties.map((party) => (
              <Panel key={party.name} className="mt-2">
                <PartyHeader
                  name={party.name}
                  portfolio={portfolios.find((p) => p.name === party.name)}
                />
                {party.marks.length ? (
                  <ul className="mt-3 divide-y divide-border border-t border-border">
                    {party.marks.map((mark) => (
                      <li
                        key={mark.serial}
                        className="flex items-baseline justify-between gap-3 py-2"
                      >
                        <a
                          href={markPath(mark.serial, mark.words)}
                          className="display min-w-0 text-pretty text-base leading-snug text-foreground hover:underline"
                        >
                          {mark.words ?? <span className="num">{mark.serial}</span>}
                        </a>
                        <span className="num shrink-0 text-xs text-muted-foreground">
                          serial {mark.serial}
                          {mark.registration ? ` · reg. ${mark.registration}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    The Board lists no mark for this party.
                  </p>
                )}
              </Panel>
            ))}
          </section>
        ) : null,
      )}
    </>
  );
}

function BoardDocket({ c }: { c: BoardCase }) {
  if (!c.docket.length) return null;
  const pending = boardPending(c);
  return (
    <section className="mt-6">
      <h2 className="label-eyebrow">
        The Board's docket · {c.docket.length} entr{c.docket.length === 1 ? "y" : "ies"}
        {pending === undefined ? "" : pending ? " · open" : ""}
      </h2>
      <Panel className="mt-2 p-0 sm:p-0">
        <ol className="divide-y divide-border">
          {c.docket.map((entry) => (
            <li key={entry.number} className="flex gap-4 px-5 py-2.5">
              <span className="num w-28 shrink-0 text-xs text-muted-foreground">
                {day(entry.date)}
              </span>
              <span className="min-w-0 text-sm text-foreground">
                {entry.text}
                {entry.due ? (
                  <span className="text-muted-foreground"> {day(entry.due)}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      </Panel>
    </section>
  );
}

/* ---------- a federal court ---------- */

export const courtLoader = async ({ params }: { params: { court: string; docket: string } }) => ({
  page: await getCourtCase({ data: { court: params.court, docket: params.docket } }),
  origin: await resolveOrigin(),
});

export type CourtLoaderData = Awaited<ReturnType<typeof courtLoader>>;

export function courtHead({
  params,
  loaderData,
}: {
  params: { court: string; docket: string };
  loaderData?: CourtLoaderData | undefined;
}) {
  const result = loaderData?.page.result;
  const origin = loaderData?.origin ?? "";
  if (result?.outcome !== "found") {
    return caseHead({
      title: `Federal case ${params.docket}`,
      description: "A federal intellectual-property case as the court's docket records it.",
      found: false,
      origin,
      trail: [],
    });
  }
  const path = courtCasePath(result);
  return caseHead({
    title: caseTitle(result),
    description: caseDescription(result, day),
    found: true,
    canonical: origin ? `${origin}${path}` : undefined,
    origin,
    trail: [
      { name: SITE_NAME, path: "/" },
      { name: "IP litigation", path: "/cases" },
      { name: result.caseName, path },
    ],
  });
}

/* A case whose parties were not retrieved is served, and not cached at the edge,
   so the next visit asks again rather than inheriting the gap for six hours. */
export const courtHeaders = ({ loaderData }: { loaderData?: CourtLoaderData | undefined }) => {
  const result = loaderData?.page.result;
  return cacheFor(result?.outcome === "found" && result.partiesRetrieved !== false);
};

const COURT_NOTE = {
  absent:
    "The federal docket archive holds no case under this address. The number may be mistyped, or belong to a different court.",
  unavailable:
    "Federal court dockets could not be reached just now, so nothing was checked — a gap, not a finding about this case. Reloading may be enough.",
} as const;

export function CourtCaseView({ docket, loaded }: { docket: string; loaded: CourtLoaderData }) {
  const { result, portfolios } = loaded.page;
  if (result.outcome !== "found") {
    return (
      <Shell eyebrow="Federal case" title={<span className="num">{docket}</span>}>
        <Missing note={COURT_NOTE[result.outcome]} />
      </Shell>
    );
  }
  const parties = orderedParties(result.parties);
  return (
    <Shell
      eyebrow={`Federal ${result.kind ? SUIT_LABEL[result.kind].toLowerCase() : "IP"} case${
        result.courtCitation ? ` · ${result.courtCitation}` : ""
      }`}
      title={result.caseName}
      share={courtCasePath(result)}
    >
      <Facts
        rows={[
          ["Court", result.courtName ?? result.courtCitation ?? result.courtId.toUpperCase()],
          ["Docket", result.docketNumber],
          ["Filed", result.filed ? day(result.filed) : undefined],
          ["Terminated", result.terminated ? day(result.terminated) : undefined],
          ["Nature of suit", result.natureOfSuit],
          ["Cause", result.cause],
          ["Assigned to", result.judge],
        ]}
      />
      {result.partiesRetrieved === false ? (
        <Panel className="mt-6">
          <p className="text-sm text-muted-foreground">
            The parties to this case could not be retrieved just now — a gap, not a finding that the
            docket names nobody. Reloading later may be enough.
          </p>
        </Panel>
      ) : parties.length ? (
        <section className="mt-6">
          <h2 className="label-eyebrow">Parties as the court records them</h2>
          {parties.map((party) => (
            <Panel key={party.name} className="mt-2">
              <PartyHeader
                name={party.name}
                role={party.roles.join(", ")}
                portfolio={portfolios.find((p) => p.name === party.name)}
              />
            </Panel>
          ))}
        </section>
      ) : (
        <Panel className="mt-6">
          <p className="text-sm text-muted-foreground">
            The docket archive lists no parties for this case.
          </p>
        </Panel>
      )}
      <Limits lines={CASE_LIMITS} source="CourtListener's archive of federal court dockets" />
    </Shell>
  );
}

/* ---------- pieces ---------- */

function Shell({
  eyebrow,
  title,
  share,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  share?: string;
  children: ReactNode;
}) {
  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="label-eyebrow">{eyebrow}</p>
            {/* A caption is prose, not a mark — so not the display serif. */}
            <h1 className="mt-1 text-pretty text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
              {title}
            </h1>
          </div>
          {share ? <ShareButton path={share} label="Share this case" /> : null}
        </div>
        {children}
      </div>
    </AppShell>
  );
}

function Facts({ rows }: { rows: Array<[string, string | undefined]> }) {
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  return (
    <Panel className="mt-5">
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
        {shown.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-xs text-muted-foreground sm:pt-0.5">{label}</dt>
            <dd className="min-w-0 text-sm text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/**
 * A party's name, the role the tribunal gave it, and its US trademark record
 * by that exact spelling. The record is OFFERED — an owner page and a search —
 * never asserted as the company's whole portfolio.
 */
function PartyHeader({
  name,
  role,
  portfolio,
}: {
  name: string;
  role?: string | undefined;
  portfolio?: PartyPortfolio | undefined;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <p className="text-base font-medium text-foreground">{name}</p>
        {role ? <p className="text-xs text-muted-foreground">{role}</p> : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {portfolio?.outcome === "found" ? (
          <>
            <a href={`/owner/${portfolio.slug}`} className="link">
              {portfolio.truncated
                ? `${portfolio.count.toLocaleString("en-US")}+`
                : portfolio.count}{" "}
              US mark{portfolio.count === 1 ? "" : "s"} recorded to this name
            </a>
            {" · "}
          </>
        ) : null}
        <Link to="/" search={{ q: name }} className="link">
          Research {name}
        </Link>
      </p>
      {portfolio?.outcome === "found" && portfolio.sample.length ? (
        <p className="w-full text-xs text-muted-foreground">
          Including{" "}
          {portfolio.sample.map((m, i) => (
            <span key={m.serial}>
              {i ? ", " : ""}
              <a href={markPath(m.serial, m.words)} className="link">
                {m.words}
              </a>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

function Limits({ lines, source }: { lines: string[]; source: string }) {
  return (
    <div className="mt-6 space-y-1.5 text-pretty text-[11px] leading-relaxed text-muted-foreground">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p>
        From {source}. Each party's trademark count is Bird's copy of USPTO's bulk register data,
        matched on spelling only.
      </p>
      <Link to="/cases" className="link inline-block">
        Recent IP litigation
      </Link>
    </div>
  );
}

function Missing({ note }: { note: string }) {
  return (
    <Panel className="mt-5">
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{note}</p>
      <Link to="/" className="link mt-3 inline-block text-sm">
        Start a new search
      </Link>
    </Panel>
  );
}
