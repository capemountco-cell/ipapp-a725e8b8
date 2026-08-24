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
import { RecordedDetail, StatusHistory } from "@/components/prop/RecordDetail";
import { ShareButton } from "@/components/prop/ShareButton";
import { Panel, PendingBar, StatusPill } from "@/components/prop/primitives";
import { statusLabel } from "@/components/prop/asset-view";
import { useMarkRecord } from "@/hooks/use-ip-data";

export const Route = createFileRoute("/mark/$serial")({
  /*
    THE SERIAL GOES IN THE TITLE, AND THE MARK TEXT CANNOT.

    This is the one page in prop built to arrive as a pasted link, so its title
    is what a recipient sees in a message preview and a tab strip before the
    page has drawn anything. A static "Trademark record" makes every shared
    record look like the same link.

    The mark's WORDS would be the better label and are not available here: the
    record is retrieved in the browser, so at head time prop holds the serial
    and nothing else. Naming the mark would mean asserting a value it has not
    read — the same refusal that governs every other figure in this product.
  */
  head: ({ params }) => {
    const title = `US trademark ${params.serial} — prop`;
    return {
      meta: [
        { title },
        {
          name: "description",
          content:
            "A US trademark record as the register holds it: numbers, dates, recorded owner, goods and services, and its status history.",
        },
        { property: "og:title", content: title },
        {
          property: "og:description",
          content: "A US trademark record, retrieved from the register and traceable to it.",
        },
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
    "The index holds this serial but publishes no mark text and owner for it, so prop has nothing to build a record from. A design-only mark is registered as a picture with no wording, which is one way this happens.",
  unavailable:
    "That lookup did not complete, so nothing was retrieved for it — a gap, not a finding about the register. Reloading may be enough.",
};

function MarkPage() {
  const { serial } = Route.useParams();
  const query = useMarkRecord(serial, true);
  const asset = query.data?.outcome === "found" ? query.data.asset : undefined;
  const outcome = query.data?.outcome;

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
          <ShareButton path={`/mark/${serial}`} label="Share this record" />
        </div>

        {asset ? (
          <>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <StatusPill status={asset.status} />
              {asset.nativeStatuses[0]?.value ? (
                <span className="text-xs text-muted-foreground">
                  {asset.nativeStatuses[0].value}
                </span>
              ) : null}
            </div>

            <p className="mt-2 text-pretty text-xs leading-snug text-muted-foreground">
              {asset.recordedOwnerId ? null : null}
              <span className="num">serial {serial}</span>
            </p>

            <div className="mt-5 space-y-4">
              <RecordedDetail asset={asset} />
              <StatusHistory asset={asset} />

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
                    Search the register for this name, and see how many are still live.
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
              Search the register instead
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
