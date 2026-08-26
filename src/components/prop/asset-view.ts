/**
 * How a record reads in a list.
 *
 * Pure and separate from the components so the rules can be tested, because
 * both of them exist to stop the same failure: a row that spends its width on
 * something that is identical in every row, and so tells the reader nothing
 * while crowding out the thing that does.
 */
import type { AssetStatus, Confidence, IpAsset, SourceProvenance } from "@/domain/types";
import type { StatusEventTone } from "@/services/normalize";

const TYPE_LABEL: Record<IpAsset["type"], string> = {
  trademark: "Trademark",
  patent: "Patent",
};

/**
 * The line under a record's title.
 *
 * A filing date appears only when the register published one. The trademark
 * index publishes none at all, so "filed —" rendered on every one of a
 * 53-record portfolio: an em dash repeated fifty-three times, saying nothing
 * each time, in a row that had no width to spare.
 */
export function assetSubtitle(
  asset: Pick<IpAsset, "type" | "jurisdiction" | "filingDate">,
): string {
  const parts = [TYPE_LABEL[asset.type], asset.jurisdiction];
  if (asset.filingDate) parts.push(`filed ${asset.filingDate}`);
  return parts.join(" · ");
}

/**
 * Whether a confidence level is worth a chip of its own.
 *
 * `medium` is the value nearly every record carries, so showing it is showing
 * the baseline — visual weight spent on a constant. High and low are the ones
 * that mean something, and they are the ones shown. A panel states the
 * baseline once so the absence of a chip is never ambiguous.
 */
export function isNotableConfidence(level: Confidence): boolean {
  return level !== "medium";
}

/** The baseline sentence that makes an absent confidence chip unambiguous. */
export const CONFIDENCE_BASELINE = "Medium source confidence unless a record says otherwise.";

/**
 * Whether a provenance badge says anything the reader does not already know.
 *
 * Everything prop holds is a fresh retrieval, so a `live` badge is a constant
 * printed beside every record — visual weight spent restating the product's
 * baseline. It is dropped for that case and ONLY that case.
 *
 * This is not a deletion of the provenance field, which CLAUDE.md § Live
 * sources rule 4 forbids: `summarizeProvenance` still counts the records, the
 * badge still renders the moment a `demo` or `mixed` one appears, and the
 * standing disclaimer states the origin in words regardless. What changes is
 * that the badge now marks an exception rather than decorating the norm — which
 * is what makes it legible when there finally is one.
 */
export function isNotableProvenance(provenance: SourceProvenance): boolean {
  return provenance.mode !== "live";
}

/**
 * How each tone of status event is drawn.
 *
 * The tones come from `normalize.ts` — this is only the paint. Four of the five
 * carry colour and the fifth deliberately does not: an event prop could not
 * read gets the plain treatment rather than a colour that would assert a
 * meaning nobody published.
 *
 * Green is spent on one thing only, the moment the right issued. That is the
 * single most consequential line in any history, and it stays legible precisely
 * because nothing else on the screen competes for the colour.
 */
export const EVENT_TONE_STYLE: Record<
  StatusEventTone,
  { dot: string; label: string; rail: string }
> = {
  granted: {
    dot: "bg-positive ring-positive/20",
    label: "text-positive-foreground",
    rail: "bg-positive/30",
  },
  // The filing. A milestone, not a state — black on grey, the way the rest of
  // the record reads, because nothing is wrong and nothing has been won yet.
  filed: {
    dot: "bg-foreground ring-foreground/15",
    label: "text-foreground",
    rail: "bg-border-strong",
  },
  pending: {
    // `swatch` because the amber is bright: a hue-matched `ring` is a halo, not
    // a boundary, and #ffab00 clears only 1.8:1 against a card on its own. The
    // other tones here are dark enough to stand without one.
    dot: "swatch bg-warning ring-warning/20",
    label: "text-warning-foreground",
    rail: "bg-warning/30",
  },
  terminal: {
    dot: "bg-destructive ring-destructive/20",
    label: "text-destructive",
    rail: "bg-destructive/30",
  },
  neutral: {
    dot: "bg-border-strong ring-border",
    label: "text-muted-foreground",
    rail: "bg-border",
  },
};

/**
 * A status the register published but prop could not map.
 *
 * `unknown` is the internal bucket name and it was reaching the screen — a
 * reader seeing "Normalized status: unknown" learns nothing except that some
 * software gave up. Everywhere else in the product this state is called
 * undetermined, and it means something specific: the right may well be alive,
 * prop simply cannot say.
 */
export function statusLabel(status: AssetStatus): string {
  return status === "unknown" ? "undetermined" : status;
}
