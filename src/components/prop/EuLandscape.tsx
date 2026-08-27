/**
 * The EU marks reading a term, beside the US ones.
 *
 * TWO PANELS, NEVER ONE FIGURE. An EU trade mark and a US trade mark are two
 * different rights, and invariant 4 says counterparts are linked and never
 * merged — so the counts sit side by side and are never added. A reader
 * weighing a name in both jurisdictions is asking two questions, and one
 * number would answer neither.
 *
 * It renders `MarkLandscape` in `compact` mode with the EU voice rather than a
 * second landscape component: the arithmetic, the buckets and the phrase rule
 * are shared, and a screen chooses how MUCH of a landscape to show without
 * getting its own opinion about what it says. § One logo runner, not two.
 */
import { Globe2 } from "lucide-react";
import { MarkLandscape } from "./MarkLandscape";
import { Panel } from "./primitives";
import { EU_REGISTER, type EuLandscapeResult } from "@/services/mark-landscape";

export function EuLandscape({
  landscape,
  pending,
}: {
  /** `null` is NOT-CHECKED — never an empty result. See below. */
  landscape: EuLandscapeResult | null | undefined;
  pending: boolean;
}) {
  /*
    NOT CHECKED IS NOT ZERO, AND THIS IS THE SCREEN WHERE THAT MATTERS MOST.

    A deployment with no EUIPO credential, or a request that did not complete,
    returns null. Printing that as "No EU mark has this name" would tell
    somebody weighing a name across two jurisdictions that one of them is clear
    when Bird never asked — § Live sources rule 6, on the panel where getting
    it wrong is most expensive.

    And it says the source was not reached WITHOUT naming a credential: the
    reader cannot set one, and § What a reader is never told keeps Bird's
    plumbing off a customer's screen. The operator sees it on /aaravos.
  */
  if (!pending && !landscape) {
    return (
      <Panel className="p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          <Globe2 aria-hidden className="size-3.5" />
          EU register
        </p>
        <p className="mt-2 text-sm font-medium text-foreground">Not checked.</p>
        <p className="mt-1.5 text-pretty text-xs leading-relaxed text-muted-foreground">
          The EU trade mark register could not be reached just now, so nothing here counts for or
          against the name in the EU. Trying again may work.
        </p>
      </Panel>
    );
  }

  if (!landscape) return null;

  return (
    <div className="flex flex-col gap-2">
      <MarkLandscape landscape={landscape} voice={EU_REGISTER} compact />
      <EuCoverage landscape={landscape} />
    </div>
  );
}

/**
 * What the EU walk could and could not see.
 *
 * TWO THINGS THE US PANEL CANNOT SAY, and both are worth the line.
 *
 * A TRUE DENOMINATOR. Markbase's `total_hits` saturates at exactly 1000, so a
 * US landscape can state what it counted and where it stopped but never how
 * many exist. EUIPO returns a real total, so "Bird read 60 of 214" is a fact
 * rather than an inference — and a count that is partial says so.
 *
 * AND WHOSE MARKS THESE ARE, USUALLY WITHHELD. Under client credentials the
 * caller is anonymous and EUIPO may hide parts of a record, so most rows come
 * back with no applicant name at all. Those rows are kept and counted, because
 * the mark exists and its status is reliable — only the owner is missing. The
 * sentence exists so an empty owner column does not read as "nobody owns
 * these", which is a claim about the register that would be flatly untrue.
 */
function EuCoverage({ landscape }: { landscape: EuLandscapeResult }) {
  const lines: string[] = [];

  if (landscape.total !== undefined && landscape.total > landscape.retrieved) {
    lines.push(
      `The register holds ${String(landscape.total)} rows for this query; Bird read ${String(landscape.retrieved)} of them.`,
    );
  }

  if (landscape.unattributed > 0) {
    lines.push(
      landscape.unattributed === landscape.retrieved
        ? "The register returned no owner for any of these rows, so who holds them is not shown."
        : `The register returned no owner for ${String(landscape.unattributed)} of these rows, so who holds them is not shown.`,
    );
  }

  if (lines.length === 0) return null;

  return (
    <p className="text-pretty px-1 text-[11px] leading-relaxed text-muted-foreground">
      {lines.join(" ")}
    </p>
  );
}
