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
  input: { entityId: string; ownerKey: string; retrievedAt: string },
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

    if (normalizeOwnerName(owner) !== input.ownerKey) {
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
