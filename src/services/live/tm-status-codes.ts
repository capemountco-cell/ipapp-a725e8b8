/**
 * USPTO trademark status codes.
 *
 * The register reports trademark status as a NUMBER drawn from a set of 100+,
 * not as text. Three rules follow from that, and each exists to prevent a
 * specific way of being wrong.
 *
 * 1. **A code maps straight to a normalized status, never via its wording.**
 *    Feeding the official descriptions through the keyword rules in
 *    `normalize.ts` would misfire badly: "Fourth Extension-Granted" reads as
 *    *granted* though it is a pending intent-to-use extension;
 *    "Publication/Registration review complete" reads as *registered* though it
 *    is pending publication; "Statement of Use-Cancellation Decided" reads as
 *    *cancelled* though the mark is alive. The number is unambiguous where the
 *    English is not.
 *
 * 2. **Only codes verified against USPTO's published list carry USPTO's
 *    wording.** Everything else gets a label that says what it is — a code in a
 *    documented range — rather than a plausible sentence nobody published.
 *    Inventing a status description is inventing a register record.
 *
 * 3. **An unmapped code resolves to `unknown`, which buckets as `undetermined`
 *    and never as inactive.** This table cannot be complete; USPTO has more
 *    codes than any one portfolio reveals and they change over time. A missing
 *    entry must degrade to "could not determine", because the alternative is
 *    reporting a live, prosecutable application as a dead right.
 */
import type { AssetStatus } from "@/domain/types";

/**
 * Codes quoted verbatim from USPTO's published status-code list.
 * If you add one, quote it — do not paraphrase.
 */
export const TM_STATUS_CODES: Record<string, { label: string; status: AssetStatus }> = {
  "601": { label: "Abandoned — Express", status: "abandoned" },
  "602": { label: "Abandoned — Failure to Respond", status: "abandoned" },
  "604": { label: "Abandoned — After inter partes decision", status: "abandoned" },
  "606": { label: "Abandoned — No Statement of Use filed", status: "abandoned" },
  "622": { label: "Misassigned Serial Number", status: "unknown" },
  "630": {
    label: "New Application — Record initialized, not assigned to examiner",
    status: "pending",
  },
  "640": { label: "Non-final action counted — Not mailed", status: "pending" },
  "641": { label: "Non-final action — Mailed", status: "pending" },
  "654": { label: "Report completed suspension check — Case still suspended", status: "pending" },
  "661": { label: "Response after non-final action — Entered", status: "pending" },
  "680": { label: "Approved for publication", status: "pending" },
  "681": { label: "Publication/Registration review complete", status: "pending" },
  "686": { label: "Published for Opposition", status: "pending" },
  // Allowance is its own milestone: examination has succeeded and only the
  // statement of use remains, so it is `allowed` rather than merely `pending`.
  "688": { label: "Notice of Allowance — Issued", status: "allowed" },
  /*
   * The 689–694 withdrawals all read like endings and none of them is one.
   * Every code here pulls an application BACK — out of allowance, out of
   * publication, out of registration — and returns it to prosecution, so the
   * right is alive and `pending`. Bucketing any of them as inactive on the
   * strength of the word "withdrawn" is precisely the failure the numeric
   * table exists to prevent.
   */
  "689": { label: "Notice of Allowance — Withdrawn", status: "pending" },
  "690": { label: "Notice of Allowance — Cancelled", status: "pending" },
  "692": { label: "Withdrawn from publication", status: "pending" },
  "693": { label: "Withdrawn from registration — Jurisdiction restored", status: "pending" },
  "694": { label: "Withdrawn from registration", status: "pending" },
  "700": { label: "Registered", status: "registered" },
  "701": { label: "Section 8 — Accepted", status: "registered" },
  "702": { label: "Section 8 and 15 — Accepted and acknowledged", status: "registered" },
  "710": { label: "Cancelled — Section 8", status: "cancelled" },
  "711": { label: "Cancelled — Section 7(d)", status: "cancelled" },
  "733": { label: "Fourth Extension — Granted", status: "pending" },
  "783": {
    label: "Statement of Use — Cancellation decided, entry of judgement deferred",
    status: "pending",
  },
  "800": { label: "Renewed Post Reg.", status: "registered" },
  "900": { label: "Expired", status: "expired" },
};

/**
 * Documented code ranges, used when a specific code is not in the table above.
 *
 * The ranges come from USPTO's own grouping of the status-code list. They give
 * a defensible BUCKET without pretending to know the exact wording — which
 * matters, because getting the bucket wrong misreports whether a right is alive
 * while getting the wording wrong merely omits detail.
 */
const TM_STATUS_RANGES: Array<{ from: number; to: number; group: string; status: AssetStatus }> = [
  { from: 600, to: 609, group: "abandonment", status: "abandoned" },
  { from: 610, to: 619, group: "abandonment", status: "abandoned" },
  { from: 630, to: 639, group: "examination", status: "pending" },
  { from: 640, to: 649, group: "office action", status: "pending" },
  { from: 650, to: 659, group: "suspension", status: "pending" },
  { from: 660, to: 669, group: "response to office action", status: "pending" },
  { from: 680, to: 687, group: "publication", status: "pending" },
  { from: 688, to: 699, group: "allowance and withdrawal", status: "pending" },
  { from: 700, to: 709, group: "registration maintenance", status: "registered" },
  { from: 710, to: 716, group: "cancellation", status: "cancelled" },
  { from: 718, to: 743, group: "intent-to-use extension", status: "pending" },
  { from: 744, to: 799, group: "statement of use", status: "pending" },
];

export interface ResolvedTrademarkStatus {
  /** What is shown to the user. Never a sentence USPTO did not publish. */
  label: string;
  status: AssetStatus;
  /** True when the exact code was not in the verified table. */
  derived: boolean;
  /** True when neither the table nor a documented range matched. */
  unrecognised: boolean;
}

/** Resolves a USPTO trademark status code without ever guessing "dead". */
export function resolveTrademarkStatusCode(code: string | undefined): ResolvedTrademarkStatus {
  const key = (code ?? "").trim();
  if (!key) {
    return {
      label: "No status reported",
      status: "unknown",
      derived: false,
      unrecognised: true,
    };
  }

  const exact = TM_STATUS_CODES[key];
  if (exact)
    return { label: exact.label, status: exact.status, derived: false, unrecognised: false };

  const numeric = Number(key);
  const range = Number.isFinite(numeric)
    ? TM_STATUS_RANGES.find((r) => numeric >= r.from && numeric <= r.to)
    : undefined;

  if (range) {
    return {
      label: `USPTO status ${key} — ${range.group}`,
      status: range.status,
      derived: true,
      unrecognised: false,
    };
  }

  /*
   * "Not recognised" put the fault on the register: it reads as though USPTO
   * published something malformed, when what actually happened is that prop's
   * table has no entry for a code USPTO documents perfectly well. The gap is
   * prop's, and the label says whose it is — which is also the sentence that
   * tells a maintainer what to do about it.
   */
  return {
    label: `USPTO status ${key} — not mapped by Bird`,
    status: "unknown",
    derived: false,
    unrecognised: true,
  };
}
