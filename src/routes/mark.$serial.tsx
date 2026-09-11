/**
 * One trademark record, at its own address.
 *
 * A SHARED RECORD NEEDS A PAGE, NOT A MODAL. The record sheet is state on
 * `MarkLandscape` — no URL, so there was literally nothing to share. The
 * obvious fix is a `?mark=` param on the landing page and it is the wrong one:
 * it drops a recipient into somebody else's search with a panel over it, and
 * makes them dismiss a sheet to reach a landscape they never asked for.
 *
 * THIS ROUTE IS POSSIBLE NOW WHERE IT WAS NOT BEFORE. `/asset/{id}` resolves a
 * record out of its owner's PROFILE and a landscape mark has none, which is the
 * dead end the sheet was built to work around. `getMarkRecord` — added with the
 * sheet — resolves a mark from the SERIAL alone: no owner, no portfolio, no
 * canonical id. A serial is exactly what a shared link can carry.
 *
 * It renders the same `RecordedDetail` and `StatusHistory` the sheet and
 * `/asset/$assetId` use. Three surfaces, one copy.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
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
import { statusAdds } from "@/services/display";
import { useMarkRecord } from "@/hooks/use-ip-data";
import { getMarkRecord } from "@/services/live/source-status";
import { cardUrl, resolveOrigin } from "@/services/og/origin";
import { fingerprintOf } from "@/services/watch/fingerprint";

export const Route = createFileRoute("/mark/$serial")({
  /*
    THE RECORD IS LOADED ON THE SERVER, AND THAT IS WHAT MAKES THE LINK CARD
    NAME THE MARK.

    This page carried a comment saying the mark's words "are not available here
    — the record is retrieved in the browser, so at head time prop holds the
    serial and nothing else". That was true of the arrangement, not of the
    problem: a route loader runs during SSR, so the record IS available before
    the head is written. Loading it here retires that limitation rather than
    documenting it.

    It matters because this is the one page in prop built to arrive as a pasted
    link. A message preview is composed by a SCRAPER, which fetches the URL once
    and reads the HTML — it never runs the page's JavaScript — so anything the
    browser fills in afterwards reaches nobody deciding whether to tap.

    The load is not extra work: `useMarkRecord` is seeded from it, so the
    browser makes no second request for the record it was served with.
  */
  loader: async ({ params }) => ({
    record: await getMarkRecord({ data: params.serial }),
    // Resolved here, not read off the root match: a child route's `matches`
    // carries no loader data — see `services/og/origin.ts`.
    origin: await resolveOrigin(),
  }),

  head: ({ params, loaderData }) => {
    const record = loaderData?.record;
    const asset = record?.outcome === "found" ? record.asset : undefined;

    /*
      NAMED BY THE MARK WHERE THERE IS ONE, AND BY THE SERIAL WHERE THERE IS
      NOT. A static "Trademark record" made every shared record look like the
      same link, and inventing a name for a record prop could not read would be
      asserting a value — the refusal that governs every other figure here.
    */
    const title = asset?.title ? `${asset.title} — US trademark` : `US trademark ${params.serial}`;

    /*
      The description is the register's own facts about this mark and nothing
      else: who holds it, what state it is in, which classes. That is what a
      recipient is deciding on, and every word of it was retrieved rather than
      composed.
    */
    const facts = asset
      ? [
          record?.owner,
          // Capitalised here and nowhere else: `statusLabel` is lowercase because
          // it sits inside sentences everywhere else in the app, and this is the
          // one place it stands as a phrase of its own.
          `${statusLabel(asset.status).replace(/^./, (c) => c.toUpperCase())} · serial ${params.serial}`,
          asset.niceClasses?.length ? `class ${asset.niceClasses.join(", ")}` : undefined,
        ]
          .filter(Boolean)
          .join(" · ")
      : "A US trademark record as the register holds it: numbers, dates, recorded owner, goods and services, and its status history.";

    /*
      THE CARD CARRIES THE MARK'S OWN DRAWING. A record sent in a message is
      decided on from its preview, and the preview showed prop's front door —
      so the one thing a mark actually looks like was missing from the one
      place most recipients ever see. `/og/mark/{serial}.png` is USPTO's own
      drawing on a card-shaped field; it falls back to prop's card when the
      register has no drawing on file, so a card never loses its picture.

      Only when the record was FOUND: a serial the index does not hold is one
      TSDR has no drawing for either, and asking would spend a request to be
      told so. The origin comes from the root loader — see `__root.tsx` for why
      an absolute URL is the whole point.
    */
    const card = asset ? cardUrl(loaderData?.origin, `/og/mark/${params.serial}.png`) : undefined;

    return {
      meta: [
        { title: `${title} — Bird` },
        { name: "description", content: facts },
        { property: "og:title", content: title },
        { property: "og:description", content: facts },
        ...(card
          ? [
              { property: "og:image", content: card },
              { property: "og:image:alt", content: `The drawing recorded for ${title}` },
              { name: "twitter:image", content: card },
              { name: "twitter:image:alt", content: `The drawing recorded for ${title}` },
            ]
          : []),
      ],
    };
  },

  component: MarkPage,
});

/** What the screen says when there is nothing to show, per outcome. */
const OUTCOME_NOTE: Record<"absent" | "unpresentable" | "unavailable", string> = {
  absent:
    "The index holds no record under this serial number. That is the index answering rather than a failed request — the number may be mistyped, or belong to a different register series.",
  unpresentable:
    "The index holds this serial but publishes no mark text and owner for it, so Bird has nothing to build a record from. A design-only mark is registered as a picture with no wording, which is one way this happens.",
  unavailable:
    "That lookup did not complete, so nothing was retrieved for it — a gap, not a finding about the register. Reloading may be enough.",
};

function MarkPage() {
  const { serial } = Route.useParams();
  const loaded = Route.useLoaderData();
  // Seeded from the loader, so the record the server already fetched is not
  // fetched again the moment the page hydrates.
  const query = useMarkRecord(serial, true, loaded.record);
  const result = query.data ?? loaded.record;
  const asset = result?.outcome === "found" ? result.asset : undefined;
  const outcome = result?.outcome;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="label-eyebrow">US trademark record</p>
            {/*
              A mark IS a name — three words, the thing itself — which is why
              § Design puts the display serif on it. The serial stands in until
              the record arrives, so the page is never headed by nothing.
            */}
            <h1 className="display mt-1 text-pretty text-2xl leading-tight text-foreground sm:text-3xl">
              {asset?.title ?? <span className="num text-muted-foreground">{serial}</span>}
            </h1>
          </div>
          {/*
            The control travels WITH the record. Somebody who was sent this link
            is the most likely person to send it on, and making them hunt for a
            way to do that is the whole gap this closes.
          */}
          {/*
            WATCH SITS BEFORE SHARE, because it is about this reader and share
            is about somebody else. Both are quiet glyphs — § Design's bezel
            means "the action on this surface", and neither of these is that.
          */}
          <div className="flex shrink-0 items-center gap-0.5">
            <SaveRecordButton
              kind="mark"
              number={serial}
              label={asset?.title}
              owner={result?.owner}
            />
            <WatchButton
              kind="mark"
              number={serial}
              label={asset?.title}
              fingerprint={asset ? fingerprintOf(asset, result?.owner) : undefined}
            />
            <ShareButton path={`/mark/${serial}`} label="Share this record" />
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

            {/*
              THE OWNER, WHICH THIS PAGE NEVER SHOWED. `canonicalize` runs here
              with no owner table — a serial lookup has no portfolio to resolve
              against — so `recordedOwnerId` never landed and the line rendered
              nothing but the serial. The register's own spelling travels beside
              the asset now, and it links into entity resolution rather than
              asserting which company it means.
            */}
            <p className="mt-2 text-pretty text-xs leading-snug text-muted-foreground">
              {result?.owner ? (
                <>
                  <Link
                    to="/"
                    search={{ q: result.owner }}
                    className="underline-offset-2 hover:text-foreground hover:underline"
                    title={`Resolve “${result.owner}” against the registers`}
                  >
                    {result.owner}
                  </Link>
                  {" · "}
                </>
              ) : null}
              <span className="num">serial {serial}</span>
            </p>

            <div className="mt-5 space-y-4">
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
                THE ONE THING A RECIPIENT CAN DO NEXT. They arrived at a single
                record; prop's actual question is who else reads this name. One
                action rather than a menu, and it is the product's own front
                door rather than a register's.
              */}
              <Link
                to="/"
                search={{ q: asset.title }}
                className="focus-ring spring-snappy flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 shadow-panel transition-[border-color,transform] hover:border-border-strong active:scale-[0.995]"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">
                    Every US mark reading {asset.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                    How many carry this name, how many are still live, and who holds them.
                  </span>
                </span>
                <span aria-hidden className="shrink-0 text-muted-foreground">
                  →
                </span>
              </Link>
            </div>
          </>
        ) : query.isPending ? (
          <PendingBar className="mt-6" label="Retrieving the register record…" />
        ) : (
          <Panel className="mt-5">
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              {
                OUTCOME_NOTE[
                  outcome === "absent" || outcome === "unpresentable" ? outcome : "unavailable"
                ]
              }
            </p>
            <Link to="/" className="link mt-3 inline-block text-sm">
              Start a new search
            </Link>
          </Panel>
        )}

        <p className="mt-6 text-pretty text-[11px] leading-relaxed text-muted-foreground">
          US register record from a third-party index, retrieved just now. Shows what is recorded —
          not whether a name can be registered, and not whether anything would be confused with
          anything else. Normalized status:{" "}
          {asset ? statusLabel(asset.status) : "not yet retrieved"}.
        </p>
      </div>
    </AppShell>
  );
}
