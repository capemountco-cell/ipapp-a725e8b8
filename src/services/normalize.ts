/**
 * Normalization service.
 *
 * Registers state statuses, owner names and jurisdictions in their own
 * vocabularies. Everything downstream — counts, filters, charts, dedup keys —
 * reads normalized values, and only from here. Source-native values are always
 * preserved alongside so a user can see what the register actually said.
 */
import type { AssetStatus, AssetType, StatusBucket } from "@/domain/types";

/* ---------- status ---------- */

/**
 * Source-native status text → normalized status.
 * Matching is substring-based on an uppercased, punctuation-stripped string so
 * that register variants ("REGISTERED", "Registered — Sec. 8 accepted") land on
 * the same normalized value.
 */
const STATUS_RULES: Array<{ match: RegExp; status: AssetStatus }> = [
  // Order matters: terminal states first, then allowed, then grant, then the
  // broad "still alive" prosecution patterns.
  { match: /\bCANCELL?ED\b|\bSURRENDER/, status: "cancelled" },
  { match: /\bEXPIRED\b|\bLAPSED\b|\bNOT IN FORCE\b/, status: "expired" },
  { match: /\bABANDON/, status: "abandoned" },
  { match: /\bWITHDRAWN\b|\bREFUSED\b/, status: "abandoned" },

  // Allowed must beat both the grant and the pending rules: "Notice of
  // Allowance Mailed -- Application Received in Office of Publications" and
  // "Publications -- Issue Fee Payment Verified" are allowed-and-awaiting-issue,
  // not granted and not merely pending.
  {
    match: /\bALLOWED\b|\bALLOWANCE\b|\bISSUE FEE\b/,
    status: "allowed",
  },

  { match: /\bGRANTED\b|\bPATENTED\b|\bISSUED\b|\bIN FORCE\b/, status: "granted" },
  { match: /\bREGISTERED\b|\bREGISTRATION\b|\bPROTECTED\b/, status: "registered" },

  /*
   * Live prosecution. Derived from the real USPTO vocabulary — see
   * uspto-status-vocabulary.test.ts, which asserts against status strings
   * captured from the live register.
   *
   * A rejection is deliberately PENDING, not abandoned: an applicant can still
   * respond to or appeal a final rejection, and reporting those rights as dead
   * would understate a live portfolio.
   */
  {
    match:
      /\bPENDING\b|\bEXAMINATION\b|\bEXAMINER\b|\bPUBLISHED\b|\bPUBLICATION\b|\bOPPOSITION\b|\bFILED\b|\bNEW APPLICATION\b|\bDOCKETED\b|\bOFFICE ACTION\b|\bNON FINAL ACTION\b|\bFINAL REJECTION\b|\bREJECTION\b|\bADVISORY ACTION\b|\bAPPEALS?\b|\bPREEXAM\b|\bAWAITING\b|\bPCT\b|\bIPER\b|\bSEARCH REPORT\b|\bRO PROCESSING\b|\bCLASSIFICATION\b|\bDISPATCH/,
    status: "pending",
  },
];

/** Normalized status → the three buckets every count and filter uses. */
export const bucketForStatus = (status: AssetStatus): StatusBucket => {
  switch (status) {
    case "registered":
    case "granted":
      return "active";
    case "pending":
    case "allowed":
      return "pending";
    case "abandoned":
    case "expired":
    case "cancelled":
      return "inactive";
    case "unknown":
      // NOT inactive. A status we could not resolve says nothing about whether
      // the right is alive, and guessing "dead" is the costlier error.
      return "undetermined";
  }
};

/** Uppercase, strip punctuation, collapse whitespace. */
const flattenStatus = (value: string) =>
  value
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function normalizeStatus(nativeStatus: string): AssetStatus {
  const flat = flattenStatus(nativeStatus);
  if (!flat) return "unknown";
  for (const rule of STATUS_RULES) {
    if (rule.match.test(flat)) return rule.status;
  }
  return "unknown";
}

/**
 * Resolves the single normalized status for a canonical asset from every
 * source-native status that described it.
 *
 * Rule: the most advanced non-terminal state wins over a merely procedural one,
 * but any terminal state (cancelled / expired / abandoned) recorded by ANY
 * source wins outright — a right that one register reports as dead is never
 * presented as active.
 */
const STATUS_PRECEDENCE: AssetStatus[] = [
  "cancelled",
  "expired",
  "abandoned",
  "registered",
  "granted",
  "allowed",
  "pending",
  "unknown",
];

export function resolveStatus(
  nativeStatuses: Array<string | { value: string; resolved?: AssetStatus | undefined }>,
): AssetStatus {
  // A source that resolved its own status wins over keyword-matching its text.
  // Re-reading the words would discard a definite answer for a guess.
  const normalized = nativeStatuses.map((entry) =>
    typeof entry === "string"
      ? normalizeStatus(entry)
      : (entry.resolved ?? normalizeStatus(entry.value)),
  );
  if (normalized.length === 0) return "unknown";
  for (const candidate of STATUS_PRECEDENCE) {
    if (normalized.includes(candidate)) return candidate;
  }
  return "unknown";
}

/* ---------- status events ---------- */

/**
 * What a dated event on a record's history MEANS, for the reader.
 *
 * Distinct from `AssetStatus`, which answers "is this right alive right now".
 * A history is a sequence of milestones, and the two most common ones are not
 * states at all: a filing is an entry into the register, and a grant is the
 * moment the right issued. Colouring a filing the same amber as an office
 * action says the application is stuck when it has only just begun.
 */
export type StatusEventTone = "granted" | "filed" | "pending" | "terminal" | "neutral";

/**
 * The one distinction `normalizeStatus` cannot draw.
 *
 * A filing is a milestone, not a state, and `STATUS_RULES` correctly buckets
 * `\bFILED\b` as `pending` — a filed application IS pending. But on a timeline
 * that paints the first line of every history the same amber as a suspension,
 * which reads as an application already in difficulty on the day it was lodged.
 */
const FILING_MILESTONE = /\bFILED\b|\bNEW APPLICATION\b|\bAPPLICATION RECEIVED\b|\bDOCKETED\b/;

const TONE_FOR_BUCKET: Record<StatusBucket, StatusEventTone> = {
  active: "granted",
  pending: "pending",
  inactive: "terminal",
  // Never coloured. An event prop could not read is a dated line to render
  // plainly, not one to paint with a meaning nobody published.
  undetermined: "neutral",
};

/**
 * Tone for one status-event line.
 *
 * Deliberately NOT a second keyword table. It reads `resolvedStatus` when the
 * source published a status code, and otherwise routes the wording through
 * `normalizeStatus` — the same table, already pinned against the register's
 * real vocabulary by `uspto-status-vocabulary.test.ts`. A parallel table would
 * drift from that one, and the drift would show up as a colour contradicting
 * the status chip beside it.
 *
 * The filing check runs first and on the wording alone, because a filing is a
 * milestone that no `AssetStatus` value distinguishes.
 */
export function statusEventTone(event: {
  code: string;
  description?: string | undefined;
  resolvedStatus?: AssetStatus | undefined;
}): StatusEventTone {
  const flat = flattenStatus([event.code, event.description].filter(Boolean).join(" "));
  if (!flat) return "neutral";
  if (FILING_MILESTONE.test(flat)) return "filed";

  const status = event.resolvedStatus ?? normalizeStatus(flat);
  return TONE_FOR_BUCKET[bucketForStatus(status)];
}

/* ---------- owner names ---------- */

/**
 * Legal-form suffixes stripped when comparing owner strings. This is a
 * deliberately conservative list: it collapses formatting differences
 * ("Veyra OpCo, LLC" vs "VEYRA OPCO LLC") without merging genuinely different
 * legal persons ("Veyra OpCo, LLC" vs "Veyra Holdings, Inc." stay distinct).
 */
const LEGAL_SUFFIXES = [
  "incorporated",
  "inc",
  "corporation",
  "corp",
  "company",
  "co",
  "limited liability company",
  "llc",
  "l l c",
  "limited",
  "ltd",
  "plc",
  "lp",
  "l p",
  "llp",
  "gmbh",
  "ag",
  "sa",
  "sas",
  "bv",
  "nv",
  "ab",
  "oy",
  "as",
  "pty",
  "kk",
];

/**
 * Whether a fragment is NOTHING BUT a legal form — `Inc.`, `L.L.C.`, `Pty`.
 *
 * Exported so `search-intent.ts` can tell a company's suffix from a real term
 * without keeping a second list of legal forms. It is the same vocabulary
 * `normalizeOwnerName` strips, and a second copy of it would drift — invariant
 * 5 keeps normalization here for exactly this reason.
 */
export function isLegalSuffix(fragment: string): boolean {
  const value = fragment
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return value.length > 0 && LEGAL_SUFFIXES.includes(value);
}

/**
 * Owner string → stable comparison key.
 * Lowercased, punctuation removed, trailing legal-form suffixes stripped.
 */
export function normalizeOwnerName(raw: string): string {
  let value = raw
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip repeated trailing suffixes: "veyra opco llc" -> "veyra opco".
  let stripped = true;
  while (stripped) {
    stripped = false;
    for (const suffix of LEGAL_SUFFIXES) {
      if (value === suffix) return value;
      if (value.endsWith(` ${suffix}`)) {
        value = value.slice(0, -(suffix.length + 1)).trim();
        stripped = true;
        break;
      }
    }
  }
  return value;
}

/* ---------- jurisdictions ---------- */

const JURISDICTION_ALIASES: Record<string, string> = {
  us: "United States",
  usa: "United States",
  "united states": "United States",
  "united states of america": "United States",
  "us (uspto)": "United States",
  eu: "European Union",
  eutm: "European Union",
  "european union": "European Union",
  "eu (euipo)": "European Union",
  gb: "United Kingdom",
  uk: "United Kingdom",
  "united kingdom": "United Kingdom",
  "gb (ukipo)": "United Kingdom",
  wo: "PCT (WIPO)",
  pct: "PCT (WIPO)",
  wipo: "PCT (WIPO)",
  "pct (wipo)": "PCT (WIPO)",
  ca: "Canada",
  canada: "Canada",
  jp: "Japan",
  japan: "Japan",
};

export function normalizeJurisdiction(raw: string): string {
  const key = raw.toLowerCase().replace(/\s+/g, " ").trim();
  return JURISDICTION_ALIASES[key] ?? raw.trim();
}

/** Short code used to build readable, stable canonical asset ids. */
const JURISDICTION_CODES: Record<string, string> = {
  "United States": "us",
  "European Union": "eu",
  "United Kingdom": "gb",
  "PCT (WIPO)": "wo",
  Canada: "ca",
  Japan: "jp",
};

export const jurisdictionCode = (normalized: string): string =>
  JURISDICTION_CODES[normalized] ??
  normalized
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/* ---------- identifiers ---------- */

/**
 * Register identifiers are printed inconsistently ("17/902,441" vs
 * "17902441"). Comparison uses an uppercased alphanumeric-only form.
 */
export const normalizeIdentifier = (raw: string): string =>
  raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Dedup key for a source record.
 *
 * Two source rows describe the SAME canonical asset when they share asset type,
 * normalized jurisdiction and an authoritative identifier. Registration and
 * publication numbers are preferred because they are assigned once and never
 * reused; the application number is the fallback for records that have not
 * issued yet.
 */
export function dedupKey(input: {
  assetType: AssetType;
  jurisdiction: string;
  registrationNumber?: string | undefined;
  publicationNumber?: string | undefined;
  applicationNumber?: string | undefined;
}): { key: string; identifier: string; assetId: string } {
  const identifier =
    input.registrationNumber ?? input.publicationNumber ?? input.applicationNumber ?? "";
  const jurisdiction = normalizeJurisdiction(input.jurisdiction);
  const normalizedIdentifier = normalizeIdentifier(identifier);
  return {
    key: [input.assetType, jurisdiction.toLowerCase(), normalizedIdentifier].join("|"),
    identifier,
    assetId: [
      input.assetType === "trademark" ? "tm" : "pt",
      jurisdictionCode(jurisdiction),
      normalizedIdentifier.toLowerCase(),
    ].join("-"),
  };
}
