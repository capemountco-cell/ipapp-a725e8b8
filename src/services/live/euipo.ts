/**
 * EUIPO's trade mark register, mapped.
 *
 * PURE. Every request lives in `euipo.server.ts`; this file is importable
 * anywhere and testable without a network — the same split `uspto-patents.ts`
 * and `markbase.ts` already follow.
 *
 * WHAT THIS REGISTER IS. An EU trade mark is one right covering all 27 member
 * states, granted by EUIPO. It is NOT the sum of the national registers: a mark
 * registered in France alone appears at INPI and not here. What it does cover
 * beyond EUTMs is Madrid — an international registration designating the EU
 * takes effect as an EU right and appears in this register with
 * `markBasis: "INTERNATIONAL_TRADEMARK"`. That is why EUIPO is the single
 * highest-value non-US source: it carries the EU-wide right and the Madrid
 * designations of it in one place.
 *
 * TWO THINGS ARE BETTER HERE THAN IN THE US PATH, AND BOTH CHANGE WHAT PROP CAN
 * HONESTLY SAY.
 *
 * The search returns `totalElements`, a TRUE total. Markbase saturates at
 * exactly 1000 (§ Markbase, specifically), so a US landscape can state what it
 * counted and where it stopped but never the real denominator. This one can.
 *
 * And the status arrives as one of eighteen NAMED values rather than a numeric
 * code whose wording defeats keyword matching. `resolveEuipoStatus` is a table
 * over a closed set, not a heuristic — and an unrecognised value still resolves
 * to `unknown` rather than to a guess, because a vocabulary can always grow.
 *
 * THE OWNER IS USUALLY ABSENT, AND THAT IS THE FLOW RATHER THAN THE DATA.
 * Under the client-credentials flow the caller is anonymous, and EUIPO states
 * it "may choose to hide specific parts of the trade mark information" —
 * visible in EUIPO's own published example, where `applicants` carries an
 * `office` and an `identifier` and no `name`. So an EU record is reliable about
 * whether a mark exists and whether it is live, and unreliable about who holds
 * it. `toEuipoRecords` reports how many rows arrived unattributed rather than
 * inventing an owner, and § Language's rule still governs what a screen may say
 * about ownership.
 */
import type { AssetStatus, SourceRecord } from "@/domain/types";

/* ---------- the wire shapes, as the published schema defines them ---------- */

/** One applicant. `name` is absent under an anonymous flow — see the header. */
export interface EuipoParty {
  office?: string | null | undefined;
  identifier?: string | null | undefined;
  name?: string | null | undefined;
}

export interface EuipoPublication {
  bulletinNumber?: string | null | undefined;
  publicationSection?: string | null | undefined;
  publicationDate?: string | null | undefined;
}

export interface EuipoTrademark {
  applicationNumber?: string | null | undefined;
  markKind?: string | null | undefined;
  markFeature?: string | null | undefined;
  markBasis?: string | null | undefined;
  wordMarkSpecification?: { verbalElement?: string | null | undefined } | null | undefined;
  /** INTEGERS here, where prop uses zero-padded strings. See `parseNiceClasses`. */
  niceClasses?: number[] | null | undefined;
  applicants?: EuipoParty[] | null | undefined;
  representatives?: EuipoParty[] | null | undefined;
  applicationDate?: string | null | undefined;
  registrationDate?: string | null | undefined;
  designationDate?: string | null | undefined;
  expiryDate?: string | null | undefined;
  publications?: EuipoPublication[] | null | undefined;
  status?: string | null | undefined;
}

export interface EuipoSearchResponse {
  trademarks?: EuipoTrademark[] | null | undefined;
  size?: number | undefined;
  /** The real figure. Not a ceiling — unlike the US index's `total_hits`. */
  totalElements?: number | undefined;
  totalPages?: number | undefined;
  page?: number | undefined;
}

/* ---------- status ---------- */

/**
 * The register's eighteen published statuses, mapped to prop's vocabulary.
 *
 * TWO OF THESE ARE THE ONES TO GET RIGHT, AND BOTH SAY "PENDING SOMETHING" WHILE
 * DESCRIBING A LIVE RIGHT.
 *
 * `CANCELLATION_PENDING` is a registered mark with a cancellation action filed
 * against it. The action may fail; until it succeeds the registration stands,
 * and filing it as dead would report an enforceable right as gone — which is
 * § Live sources rule 7 in the direction that does the most damage.
 * `OPPOSITION_PENDING` is the mirror image: an application being opposed is
 * still in prosecution, not yet a right, so it is pending rather than active.
 *
 * `ACCEPTED` and `APPEALABLE` are likewise mid-prosecution rather than granted.
 */
const STATUS: Record<string, AssetStatus> = {
  RECEIVED: "pending",
  UNDER_EXAMINATION: "pending",
  ACCEPTANCE_PENDING: "pending",
  ACCEPTED: "pending",
  APPLICATION_PUBLISHED: "pending",
  START_OF_OPPOSITION_PERIOD: "pending",
  OPPOSITION_PENDING: "pending",
  APPEALED: "pending",
  APPEALABLE: "pending",
  REGISTRATION_PENDING: "pending",

  REGISTERED: "registered",
  // A live registration with an action filed against it. Still enforceable.
  CANCELLATION_PENDING: "registered",

  WITHDRAWN: "abandoned",
  REFUSED: "abandoned",
  SURRENDERED: "cancelled",
  CANCELLED: "cancelled",
  REMOVED_FROM_REGISTER: "cancelled",
  EXPIRED: "expired",
};

export interface ResolvedEuipoStatus {
  status: AssetStatus;
  /** The register's own word, kept for `nativeStatus` — invariant 6. */
  label: string;
}

/**
 * A published status, resolved. An unrecognised one is `unknown`, never a
 * guess: the enum is closed today and vocabularies grow, and a status prop
 * cannot read is a real bucket (`undetermined`) rather than a dead right.
 */
export function resolveEuipoStatus(value: string | null | undefined): ResolvedEuipoStatus {
  const raw = (value ?? "").trim().toUpperCase();
  if (!raw) return { status: "unknown", label: "Status not published" };

  const status = STATUS[raw];
  // `REMOVED_FROM_REGISTER` -> `Removed from register`. The register's own
  // value, made readable, rather than a label prop authored for it.
  const label = raw.charAt(0) + raw.slice(1).toLowerCase().replace(/_/g, " ");
  return { status: status ?? "unknown", label };
}

/* ---------- values ---------- */

const trimmed = (value: string | null | undefined): string | undefined => {
  const text = (value ?? "").trim();
  return text ? text : undefined;
};

/**
 * Dates arrive ISO already (`1997-02-10`), so this validates rather than
 * converts — and validating still matters, because the US path taught that a
 * register will happily publish `00000000` where it holds no date. Anything
 * that is not a real calendar date is left ABSENT rather than coerced.
 */
export function toIsoDate(value: string | null | undefined): string | undefined {
  const raw = trimmed(value);
  if (!raw) return undefined;

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!match) return undefined;
  const [, y, m, d] = match;
  if (m === "00" || d === "00") return undefined;
  return `${y}-${m}-${d}`;
}

/**
 * `[33]` -> `["033"]`.
 *
 * EUIPO publishes Nice classes as INTEGERS and prop stores them zero-padded to
 * three characters, which is what the class filter, the landscape's class
 * chips and the design index all compare on. Skipping this would put `33` and
 * `033` in the same column and quietly split one class into two.
 */
export function parseNiceClasses(classes: number[] | null | undefined): string[] | undefined {
  const parts = (classes ?? [])
    .filter((c): c is number => typeof c === "number" && Number.isFinite(c) && c >= 1 && c <= 45)
    .map((c) => String(c).padStart(3, "0"));
  return parts.length ? [...new Set(parts)] : undefined;
}

/** The EU public register, where any row here can be checked by a reader. */
export const euipoRecordUrl = (applicationNumber: string): string =>
  `https://www.tmdn.org/tmview/#/tmview/detail/EM500000${applicationNumber}`;

/* ---------- the query ---------- */

/**
 * RSQL, which is what this API's `query` parameter speaks.
 *
 * `;` is AND and `,` is OR; `*` is the wildcard on `==`. The syntax is
 * URI-safe by design, so nothing here needs encoding — that is RSQL's stated
 * reason for existing.
 *
 * THE TERM IS QUOTED, AND THAT IS NOT COSMETIC. A mark can contain a space, a
 * comma or a semicolon, and all three are RSQL operators: unquoted, `HEY, YOU`
 * would parse as two alternatives rather than one phrase. Single quotes are the
 * grammar's own escape hatch, and a literal quote inside the term is
 * backslash-escaped as the grammar requires.
 */
export function quoteRsql(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/**
 * Marks whose text CONTAINS the term.
 *
 * Deliberately a superset of what prop counts: `matchTerm` in
 * `mark-landscape.ts` is a phrase rule over whole words and rejects a mid-word
 * hit, so retrieval over-fetches and the pure rule decides. That is the same
 * division the design search and the register spine already use — and it is
 * what keeps ONE definition of "reads this name" across every jurisdiction
 * rather than letting each register's query language have an opinion.
 */
export function verbalElementQuery(term: string): string {
  return `wordMarkSpecification.verbalElement==${quoteRsql(`*${term}*`)}`;
}

/** Narrows a query to one Nice class. `033` and `33` both mean class 33. */
export function withNiceClass(query: string, niceClass: string | undefined): string {
  const n = Number(niceClass);
  if (!niceClass || !Number.isFinite(n) || n < 1 || n > 45) return query;
  return `${query};niceClasses==${String(n)}`;
}

/* ---------- records ---------- */

export interface MappedEuipoTrademarks {
  records: SourceRecord[];
  /** Rows dropped for want of an application number or mark text. */
  skipped: number;
  /** Rows whose published status is outside the mapped set. */
  unresolvedStatuses: number;
  /**
   * Rows that arrived with NO applicant name.
   *
   * Counted rather than hidden: under an anonymous flow this is most of them,
   * and a screen that shows EU marks without saying their ownership was
   * withheld implies prop looked and found nothing.
   */
  unattributed: number;
}

/**
 * Search rows to `SourceRecord`s.
 *
 * A ROW WITH NO APPLICANT NAME IS KEPT, WHICH IS THE OPPOSITE OF THE US PATH.
 * `toTrademarkRecords` drops a row with no owner because there the owner is the
 * question — records are retrieved by owner, so one without is unattributable.
 * Here the owner is routinely withheld by the flow itself, and dropping those
 * would discard the whole register to protect a field the landscape does not
 * ask about. The count travels on `unattributed` instead.
 */
export function toEuipoRecords(
  response: EuipoSearchResponse,
  input: { entityId: string; retrievedAt: string },
): MappedEuipoTrademarks {
  const records: SourceRecord[] = [];
  let skipped = 0;
  let unresolvedStatuses = 0;
  let unattributed = 0;

  for (const row of response.trademarks ?? []) {
    const applicationNumber = trimmed(row.applicationNumber);
    const mark = trimmed(row.wordMarkSpecification?.verbalElement);

    /*
     * No number and the row cannot be deduplicated or verified; no verbal
     * element and there is nothing to match a term against. A figurative mark
     * legitimately has no words — `markFeature: "FIGURATIVE"` — and is dropped
     * here rather than titled with something prop invented, exactly as the US
     * path drops a design-only mark. The count is reported, not absorbed.
     */
    if (!applicationNumber || !mark) {
      skipped += 1;
      continue;
    }

    const status = resolveEuipoStatus(row.status);
    if (status.status === "unknown") unresolvedStatuses += 1;

    const owner = trimmed(row.applicants?.find((a) => trimmed(a.name))?.name);
    if (!owner) unattributed += 1;

    records.push({
      id: `eutm-${applicationNumber}`,
      register: "euipo-esearch",
      retrievedAt: input.retrievedAt,
      url: euipoRecordUrl(applicationNumber),
      assetType: "trademark",
      /*
       * `EM` is the register's own code for the EU-wide right, and it is the
       * jurisdiction of the RIGHT rather than of its holder — a US company's
       * EUTM is still an EU right. `normalize.ts` owns what this becomes.
       */
      nativeJurisdiction: "EM",
      applicationNumber,
      /*
       * NO registration number, and that is the register rather than an
       * omission: an EUTM keeps ONE number from application to registration.
       * Synthesising a second identifier would give the dedup key two values
       * for one right.
       */
      title: mark,
      /*
       * Stated as withheld rather than left blank. `nativeOwnerName` is a
       * required field and an empty string would read downstream as an owner
       * whose name is nothing; this says which of the two happened.
       */
      nativeOwnerName: owner ?? "Not published by the register",
      nativeStatus: status.label,
      // The register's own enum value, kept beside the readable form of it.
      nativeStatusCode: trimmed(row.status)?.toUpperCase(),
      resolvedStatus: status.status,
      filingDate: toIsoDate(row.applicationDate),
      registrationDate: toIsoDate(row.registrationDate),
      niceClasses: parseNiceClasses(row.niceClasses),
      entityId: input.entityId,
      isDemo: false,
    });
  }

  return { records, skipped, unresolvedStatuses, unattributed };
}

/**
 * What the search says about its own completeness.
 *
 * `totalElements` is the register's real count, so unlike every other source
 * prop reads, "how many were there" and "how many did we retrieve" are
 * different numbers prop can BOTH state. `truncated` is therefore a fact rather
 * than an inference.
 */
export interface EuipoCoverage {
  retrieved: number;
  /** The register's own total. Absent only if the response omitted it. */
  total: number | undefined;
  truncated: boolean;
}

export function euipoCoverage(response: EuipoSearchResponse, retrieved: number): EuipoCoverage {
  const total = typeof response.totalElements === "number" ? response.totalElements : undefined;
  return { retrieved, total, truncated: total !== undefined && retrieved < total };
}
