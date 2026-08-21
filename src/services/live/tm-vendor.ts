/**
 * Pure mapping from a third-party USPTO trademark index into prop's domain.
 *
 * WHY A VENDOR AT ALL. USPTO publishes no API that turns an owner name into a
 * company's marks — TSDR retrieves a mark you can already identify by number,
 * and every owner-search path on api.uspto.gov returns "no such route". Vendors
 * close that gap by ingesting USPTO's bulk trademark data and indexing it by
 * owner. What they return is a copy of the register, not the register, and the
 * product says so: these records carry `register: "uspto-tsdr"` for the source
 * they derive from, and the profile states that discovery ran through an index.
 *
 * WHAT THIS MEANS FOR TRUST. A vendor row is only as good as their ingest, so
 * nothing here is embellished. A row missing a serial number is dropped and
 * counted. A row whose owner does not normalize to the entity being researched
 * is dropped and counted — vendor owner search is a substring match, so
 * "Halcyon Tech" returns "Halcyon Technologies, LLC" too, and merging those
 * would be exactly the entity conflation prop exists to prevent.
 *
 * See `tm-status-codes.ts` for why status is resolved from the numeric code
 * rather than from any wording.
 */
import type { SourceRecord } from "@/domain/types";
import { normalizeOwnerName } from "../normalize";
import { resolveTrademarkStatusCode } from "./tm-status-codes";

/* ---------- the shape the vendor returns ---------- */

export interface VendorTrademarkRow {
  serial_number?: string;
  registration_number?: string;
  status_code?: string;
  status_date?: string;
  mark?: string;
  classes?: string;
  descriptions?: string;
  owner_name?: string;
  owner_country?: string;
}

export interface VendorSearchResponse {
  results?: VendorTrademarkRow[];
  total_count?: number;
}

/* ---------- helpers ---------- */

const trimmed = (value: string | undefined): string | undefined => {
  const text = value?.trim();
  return text ? text : undefined;
};

/**
 * The vendor sends dates as `YYYYMMDD`. Anything else is left alone rather than
 * coerced — a malformed date is better absent than silently wrong.
 */
export function toIsoDate(value: string | undefined): string | undefined {
  const raw = trimmed(value);
  if (!raw || !/^\d{8}$/.test(raw)) return undefined;

  const [y, m, d] = [raw.slice(0, 4), raw.slice(4, 6), raw.slice(6, 8)];
  if (m === "00" || d === "00") return undefined;
  return `${y}-${m}-${d}`;
}

/** `0000000` is the vendor's placeholder for "not registered", not a number. */
const realRegistrationNumber = (value: string | undefined): string | undefined => {
  const raw = trimmed(value);
  return !raw || /^0+$/.test(raw) ? undefined : raw;
};

/** `"042"` or `"009,042"` → `["042", "009"]`, order preserved, blanks dropped. */
export function parseClasses(value: string | undefined): string[] | undefined {
  const parts = (trimmed(value) ?? "")
    .split(/[,;|\s]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  return parts.length ? [...new Set(parts)] : undefined;
}

/* ---------- mapping ---------- */

export interface MappedTrademarks {
  records: SourceRecord[];
  /** Rows dropped for want of a serial number, mark text or owner. */
  skipped: number;
  /** Rows belonging to a different company that merely matched the substring. */
  otherOwners: number;
  /** Distinct owner strings that were filtered out, for the coverage note. */
  otherOwnerNames: string[];
  /** Rows whose USPTO status code is not in the table — status undetermined. */
  unresolvedStatuses: number;
}

/**
 * Maps vendor rows for ONE entity.
 *
 * `ownerKey` is the normalized owner key of the entity being researched. Rows
 * are kept only when their own owner string normalizes to the same key, which
 * is what stops a substring match from merging unrelated companies.
 */
export function toTrademarkRecords(
  response: VendorSearchResponse,
  input: {
    entityId: string;
    /**
     * Owner key to filter to. Omit ONLY when every owner is wanted — the
     * similarity look-up is the one such case, because a conflicting mark is
     * interesting precisely because someone else owns it.
     */
    ownerKey?: string | undefined;
    retrievedAt: string;
  },
): MappedTrademarks {
  const records: SourceRecord[] = [];
  const otherOwners = new Set<string>();
  let skipped = 0;
  let unresolvedStatuses = 0;

  for (const row of response.results ?? []) {
    const serial = trimmed(row.serial_number);
    const mark = trimmed(row.mark);
    const owner = trimmed(row.owner_name);

    // A mark with no serial number cannot be deduplicated or verified, and one
    // with no owner cannot be attributed. Neither is worth guessing at.
    if (!serial || !mark || !owner) {
      skipped += 1;
      continue;
    }

    if (input.ownerKey && normalizeOwnerName(owner) !== input.ownerKey) {
      otherOwners.add(owner);
      continue;
    }

    const status = resolveTrademarkStatusCode(row.status_code);
    if (status.status === "unknown") unresolvedStatuses += 1;

    const registrationNumber = realRegistrationNumber(row.registration_number);

    records.push({
      id: `tm-${serial}`,
      // The records originate in USPTO's trademark register; the vendor is the
      // index that found them. Provenance beyond that is stated on the profile.
      register: "uspto-tsdr",
      retrievedAt: input.retrievedAt,
      // TSDR by serial number is where anyone can verify this row.
      url: `https://tsdr.uspto.gov/#caseNumber=${serial}&caseType=SERIAL_NO&searchType=statusSearch`,
      assetType: "trademark",
      // Always US: this index covers the USPTO register only. `owner_country`
      // is where the OWNER sits, which is a different question — a Japanese
      // company's US registration is still a US right.
      nativeJurisdiction: "US",
      applicationNumber: serial,
      registrationNumber,
      title: mark,
      nativeOwnerName: owner,
      nativeStatus: status.label,
      // Resolved from the numeric code. Without this, canonicalization would
      // re-read the label and file "Renewed Post Reg." as undetermined.
      resolvedStatus: status.status,
      // This index publishes no filing date. Left absent rather than derived
      // from the serial number — field completeness reports the gap.
      filingDate: undefined,
      statusChangedOn: toIsoDate(row.status_date),
      niceClasses: parseClasses(row.classes),
      goodsAndServices: trimmed(row.descriptions),
      entityId: input.entityId,
      isDemo: false,
    });
  }

  return {
    records,
    skipped,
    otherOwners: otherOwners.size,
    otherOwnerNames: [...otherOwners].sort(),
    unresolvedStatuses,
  };
}

/* ---------- entity resolution from the trademark index ---------- */

export interface TrademarkOwnerGroup {
  /** Owner normalization key — the identity that spelling variants collapse to. */
  key: string;
  /** The spelling seen most often, used for display. */
  displayName: string;
  /** Every spelling the index carries, so the variance is visible. */
  variants: string[];
  marks: number;
}

/**
 * Groups vendor rows by owner.
 *
 * This is what lets a search for a BRAND find the company behind it: searching
 * "Instagram" as mark text returns the INSTAGRAM registration and, with it,
 * "Instagram, LLC" as an owner. A patent-applicant facet cannot make that leap,
 * because the applicant on Meta's patents is Meta.
 */
export function groupTrademarkOwners(response: VendorSearchResponse): TrademarkOwnerGroup[] {
  const groups = new Map<string, TrademarkOwnerGroup & { counts: Map<string, number> }>();

  for (const row of response.results ?? []) {
    const owner = trimmed(row.owner_name);
    // The same three fields `toTrademarkRecords` requires. Counting a row here
    // that the profile later drops would make the candidate card promise more
    // marks than the profile shows.
    if (!owner || !trimmed(row.serial_number) || !trimmed(row.mark)) continue;

    const key = normalizeOwnerName(owner);
    if (!key) continue;

    const existing = groups.get(key);
    if (existing) {
      existing.marks += 1;
      existing.counts.set(owner, (existing.counts.get(owner) ?? 0) + 1);
      if (!existing.variants.includes(owner)) existing.variants.push(owner);
      // Display the spelling the index uses most often for this owner.
      const best = [...existing.counts.entries()].sort((a, b) => b[1] - a[1])[0];
      if (best) existing.displayName = best[0];
    } else {
      groups.set(key, {
        key,
        displayName: owner,
        variants: [owner],
        marks: 1,
        counts: new Map([[owner, 1]]),
      });
    }
  }

  return [...groups.values()]
    .map(({ counts: _counts, ...group }) => group)
    .sort((a, b) => b.marks - a.marks);
}
