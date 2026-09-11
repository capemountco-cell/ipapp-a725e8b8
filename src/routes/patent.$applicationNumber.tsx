/**
 * One patent record, at its own address.
 *
 * THE MIRROR OF `/mark/$serial`, AND IT EXISTS FOR THE SAME REASON THAT ONE
 * DOES. A patent had no shareable page: `/asset/{id}` resolves a record out of
 * its owner's PROFILE — no register offers "fetch one record by prop's
 * canonical id" — so a shared patent link had to carry a `?from=`, and that
 * route has no loader, so its preview card said "Record detail — prop" about
 * every patent anybody ever sent. The application number is the patent's
 * equivalent of a serial: the handle the register itself is keyed by, and
 * exactly what a link can carry.
 *
 * A PATENT TITLE IS A SENTENCE, NOT A NAME, which is the one place this page
 * departs from the mark page it otherwise copies. § Design puts the display
 * serif on titles because a mark IS a name — three words, the thing itself —
 * and "Adaptive physical downlink control channel (PDCCH) monitoring" set that
 * way is five lines of decoration before a single fact. A specification title
 * is prose and is set as prose.
 *
 * It renders the same `RecordedDetail` and `StatusHistory` as the sheet,
 * `/asset/$assetId` and the mark page. Four surfaces, one copy.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import { PatentDrawingPanel } from "@/components/prop/PatentDrawing";
import { printNumber } from "@/services/live/patent-drawing";
import {
  RecordedDetail,
  BoardProceedingsPanel,
  StatusHistory,
} from "@/components/prop/RecordDetail";
import { SaveRecordButton } from "@/components/prop/SaveRecordButton";
import { ShareButton } from "@/components/prop/ShareButton";
import { WatchButton } from "@/components/prop/WatchButton";
import { Panel, PendingBar, StatusPill } from "@/components/prop/primitives";
import { statusLabel } from "@/components/prop/asset-view";
import { usePatentRecord } from "@/hooks/use-ip-data";
import { collapseRepeatedName, statusAdds } from "@/services/display";
import { getPatentRecord } from "@/services/live/source-status";
import { cardUrl, resolveOrigin } from "@/services/og/origin";
import { fingerprintOf } from "@/services/watch/fingerprint";

/**
 * How the number in the address should READ.
 *
 * A GRANT NUMBER IS NOT AN APPLICATION NUMBER, and printing one as the other is
 * a small lie that a reader checking prop against a news story will catch
 * immediately. `RE47533` in the address is `RE47,533` in every citation of it,
 * so the page prints the commas back: a patent number is grouped in threes from
 * the right, after its series prefix.
 */
function citedNumber(raw: string): { label: string; printed: string } {
  const grant = printNumber(raw);
  if (!grant) return { label: "application", printed: raw };

  const [, prefix = "", digits = ""] = /^([A-Z]*)(\d+)$/.exec(grant) ?? [];
  // An application number is all digits and is never grouped; only a grant is.
  if (!prefix) return { label: "application", printed: raw };
  return { label: "patent", printed: `${prefix}${digits.replace(/\B(?=(\d{3})+$)/g, ",")}` };
}

export const Route = createFileRoute("/patent/$applicationNumber")({
  /*
    LOADED ON THE SERVER, WHICH IS THE WHOLE POINT OF THE ROUTE. A message
    preview is composed by a SCRAPER: it fetches the URL once and reads the
    HTML, and never runs the page's JavaScript. Anything the browser fills in
    afterwards reaches nobody deciding whether to tap.

    The load is not extra work — `usePatentRecord` is seeded from it, so the
    browser makes no second request for the record it was served with.
  */
  loader: async ({ params }) => ({
    record: await getPatentRecord({ data: params.applicationNumber }),
    // Resolved here, not read off the root match: a child route's `matches`
    // carries no loader data — see `services/og/origin.ts`.
    origin: await resolveOrigin(),
  }),

  head: ({ params, loaderData }) => {
    const record = loaderData?.record;
    const asset = record?.outcome === "found" ? record.asset : undefined;

    /*
      NAMED BY THE INVENTION WHERE THERE IS ONE, AND BY THE NUMBER WHERE THERE
      IS NOT. Inventing a name for a record prop could not read would be
      asserting a value, which is the refusal governing every other figure here.
    */
    const title = asset?.title
      ? `${asset.title} — US patent`
      : `US ${citedNumber(params.applicationNumber).label} ${citedNumber(params.applicationNumber).printed}`;

    const facts = asset
      ? [
          record?.owner ? collapseRepeatedName(record.owner) : undefined,
          `${statusLabel(asset.status).replace(/^./, (c) => c.toUpperCase())} · application ${params.applicationNumber}`,
          asset.filingDate ? `filed ${asset.filingDate.slice(0, 4)}` : undefined,
        ]
          .filter(Boolean)
          .join(" · ")
      : "A US patent application as the register holds it: numbers, dates, recorded applicant, classifications, and its status history.";

    /*
      THE CARD CARRIES THE PUBLISHED FIGURE — the same picture § The picture
      USPTO printed puts at the top of this page, on a card-shaped field. It is
      keyed on the PUBLICATION number, because that is what the document
      endpoint takes and an application number is a different series; an
      application that has not published has no document and keeps prop's own
      card. See `lib/og-image.server.ts` for the fallback, which is why a card
      can never end up with no picture at all.
    */
    const publication = asset?.publicationNumber;
    const card = publication
      ? cardUrl(loaderData?.origin, `/og/patent/${encodeURIComponent(publication)}.png`)
      : undefined;

    return {
      meta: [
        { title: `${title} — Bird` },
        { name: "description", content: facts },
        { property: "og:title", content: title },
        { property: "og:description", content: facts },
        ...(card
          ? [
              { property: "og:image", content: card },
              { property: "og:image:alt", content: `A drawing published with ${title}` },
              { name: "twitter:image", content: card },
              { name: "twitter:image:alt", content: `A drawing published with ${title}` },
            ]
          : []),
      ],
    };
  },

  component: PatentPage,
});

/** What the screen says when there is nothing to show, per outcome. */
const OUTCOME_NOTE: Record<"absent" | "unavailable" | "not-configured", string> = {
  absent:
    "The register holds no application under this number. That is the register answering rather than a failed request — the number may be mistyped, or belong to a different series.",
  unavailable:
    "That lookup did not complete, so nothing was retrieved for it — a gap, not a finding about the register. Reloading may be enough.",
  /*
    THE ONE OUTCOME A MARK PAGE NEVER HAS. US trademarks are live with no
    credential; patents need a key, so a deployment without one has to say the
    register was never asked. Printing that as "no such application" would tell
    a recipient a real filing does not exist.
  */
  "not-configured":
    "The patent register could not be reached just now, so this record was not retrieved. That is a gap on Bird\u2019s side rather than a statement about the application — try again in a moment.",
};

function PatentPage() {
  const { applicationNumber } = Route.useParams();
  const loaded = Route.useLoaderData();
  const query = usePatentRecord(applicationNumber, true, loaded.record);
  const result = query.data ?? loaded.record;
  const asset = result?.outcome === "found" ? result.asset : undefined;
  const outcome = result?.outcome;
  const owner = result?.owner ? collapseRepeatedName(result.owner) : undefined;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="label-eyebrow">US patent record</p>
            {/*
              PROSE, NOT THE DISPLAY SERIF — see the note at the top of the
              file. The number stands in until the record arrives, so the page
              is never headed by nothing.
            */}
            <h1 className="mt-1 text-pretty text-xl leading-snug font-semibold text-foreground sm:text-2xl">
              {asset?.title ?? (
                <span className="num text-muted-foreground">
                  {citedNumber(applicationNumber).printed}
                </span>
              )}
            </h1>
          </div>
          {/*
            The control travels WITH the record. Somebody who was sent this link
            is the most likely person to send it on.
          */}
          <div className="flex shrink-0 items-center gap-0.5">
            <SaveRecordButton
              kind="patent"
              number={applicationNumber}
              label={asset?.title}
              owner={owner}
            />
            <WatchButton
              kind="patent"
              number={applicationNumber}
              label={asset?.title}
              fingerprint={asset ? fingerprintOf(asset, owner) : undefined}
            />
            <ShareButton path={`/patent/${applicationNumber}`} label="Share this record" />
          </div>
        </div>

        {asset ? (
          <>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <StatusPill status={asset.status} />
              {/*
                THE REGISTER'S WORDING ONLY WHEN IT ADDS SOMETHING. The pill
                already says "Registered"; printing the register's own
                "Registered" beside it read as a rendering fault. See
                `statusAdds`.
              */}
              {statusAdds(asset.nativeStatuses[0]?.value, statusLabel(asset.status)) ? (
                <span className="text-xs text-muted-foreground">
                  {statusAdds(asset.nativeStatuses[0]?.value, statusLabel(asset.status))}
                </span>
              ) : null}
            </div>

            <p className="mt-2 text-pretty text-xs leading-snug text-muted-foreground">
              {owner ? (
                <>
                  {/*
                    THE APPLICANT LINKS INTO ENTITY RESOLUTION rather than
                    asserting which company it means — the same hand-off a
                    landscape row makes for an owner. `collapseRepeatedName`
                    because the register publishes "APPLE INC. APPLE INC." and
                    a reader cannot tell prop's repetition from its source's.
                  */}
                  <Link
                    to="/"
                    search={{ q: owner }}
                    className="underline-offset-2 hover:text-foreground hover:underline"
                    title={`Resolve “${owner}” against the registers`}
                  >
                    {owner}
                  </Link>
                  {" · "}
                </>
              ) : null}
              <span className="num">
                {citedNumber(applicationNumber).label} {citedNumber(applicationNumber).printed}
              </span>
            </p>

            <div className="mt-5 space-y-4">
              {/*
                THE DRAWING LEADS HERE TOO. This is the page a shared patent
                link opens, so it is often the first thing a recipient has ever
                seen of the invention — and a title, a number and three dates
                say less in a glance than the figure does.
              */}
              <PatentDrawingPanel publicationNumber={asset.publicationNumber} />

              <RecordedDetail asset={asset} />
              <StatusHistory asset={asset} />
              {/*
                THE HISTORY COMES FIRST AND THE EXPLANATION ANSWERS IT.
              
                "Why this status" sat above the timeline, so a reader met an offer to
                explain a state before they had seen how the record reached it — and the
                panel is closed, so the first thing on the page after the mark's own
                facts was a question with nothing behind it. The dated milestones are
                the evidence; the explanation is what the register's rules make of
                them. Evidence, then reading — the order `verdictLines` follows above
                its own arithmetic, and the order the milestone summaries now make
                worth having: the timeline says what happened, and this says what the
                state means from here.
              */}
              <BoardProceedingsPanel asset={asset} />

              {/*
                THE ONE THING A RECIPIENT CAN DO NEXT, and for a patent it is the
                HOLDER rather than the name. A mark page offers "every US mark
                reading this", because a mark is a name others may also hold; a
                patent title is a description of one invention and searching the
                register for it answers nothing. What a reader wants next is the
                rest of this applicant's portfolio.
              */}
              {owner ? (
                <Link
                  to="/"
                  search={{ q: owner }}
                  className="focus-ring spring-snappy flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 shadow-panel transition-[border-color,transform] hover:border-border-strong active:scale-[0.995]"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">
                      What else {owner} holds
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      Resolve the applicant against the registers and open its portfolio.
                    </span>
                  </span>
                  <span aria-hidden className="shrink-0 text-muted-foreground">
                    →
                  </span>
                </Link>
              ) : null}
            </div>
          </>
        ) : query.isPending ? (
          <PendingBar className="mt-6" label="Retrieving the register record…" />
        ) : (
          <div className="mt-5 space-y-4">
            {/*
              THE PICTURE DOES NOT WAIT ON THE RECORD, and this is the one page
              where that matters most. The published document is served by a
              different endpoint from the register lookup — see § The picture
              USPTO printed — so when somebody arrives with a patent NUMBER,
              prop can show the figure whether or not the register answered. A
              page that had the drawing in reach and printed only a sentence
              about a failed request would be describing its own plumbing where
              a reader wanted the invention.

              Keyed on the number in the ADDRESS, because a cited patent number
              IS the published document's number — `RE47,533` reduces to
              `RE47533`, which the document endpoint takes. `printNumber`
              returns nothing for an application number, so an ordinary
              `/patent/19648972` link asks for no picture at all.
            */}
            <PatentDrawingPanel publicationNumber={printNumber(applicationNumber)} />

            <Panel>
              <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
                {
                  OUTCOME_NOTE[
                    outcome === "absent" || outcome === "not-configured" ? outcome : "unavailable"
                  ]
                }
              </p>
              <Link to="/" className="link mt-3 inline-block text-sm">
                Start a new search
              </Link>
            </Panel>
          </div>
        )}

        <p className="mt-6 text-pretty text-[11px] leading-relaxed text-muted-foreground">
          US application data from the USPTO Open Data Portal, retrieved just now. Shows what is
          recorded — not whether a claim is valid, and not whether anything infringes anything else.
          Normalized status: {asset ? statusLabel(asset.status) : "not yet retrieved"}.
        </p>
      </div>
    </AppShell>
  );
}
