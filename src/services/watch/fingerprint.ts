/**
 * What "this record changed" means, and what prop says about it. Pure.
 *
 * A WATCH IS ONLY AS HONEST AS ITS DEFINITION OF A CHANGE. Notifying somebody
 * that their mark moved is a claim about the register, and the two ways to get
 * it wrong are opposite and both bad: too broad and a reader is woken by a
 * whitespace difference in a field nobody reads, too narrow and the one thing
 * they were watching for goes past unnoticed.
 *
 * SO THE FINGERPRINT IS AN EXPLICIT LIST OF FACTS, not a hash of the record.
 * Hashing the whole thing would fire on any field the index reformats, on a
 * retrieval timestamp, on a re-ordered array — none of which is news. These are
 * the fields that mean something moved:
 *
 *   * the normalized status, which is the whole point (pending -> registered,
 *     live -> cancelled);
 *   * the register's OWN status wording, because USPTO distinguishes states
 *     prop's five buckets deliberately do not — "Section 8 accepted" and
 *     "Renewed" are both `active` and are different events;
 *   * the recorded owner, normalized, so an assignment shows up and a change of
 *     casing does not;
 *   * the identifiers, because an application gaining a registration number IS
 *     the event most people are waiting for;
 *   * the dates the register stamps on those events.
 *
 * NOTHING HERE IS A COPY OF THE RECORD. § The register spine allows one cache
 * and this is not a second: what is stored is a digest to compare, never
 * anything prop displays. A reader always sees the live record.
 */
import type { AssetStatus, IpAsset } from "@/domain/types";
import { normalizeOwnerName } from "../normalize";
import { statusLabel } from "@/components/prop/asset-view";

/** The facts a change is measured over, in a fixed order. */
export interface WatchedFacts {
  status: AssetStatus;
  nativeStatus: string;
  owner: string;
  registrationNumber: string;
  publicationNumber: string;
  registrationDate: string;
  /**
   * When the register last stamped a status event.
   *
   * TAKEN FROM `statusEvents` RATHER THAN FROM A FIELD, because `IpAsset` has
   * no `statusChangedOn` — that lives on `SourceRecord`, and canonicalization
   * turns it into the event list. The LATEST event's date is the fact worth
   * watching: USPTO stamps one whenever a mark's prosecution moves, including
   * moves that land in the same normalized bucket.
   */
  statusChangedOn: string;
}

const clean = (value: string | undefined): string => (value ?? "").trim();

/** The most recent status event's date, or nothing when none is stamped. */
function latestEventDate(asset: IpAsset): string {
  let latest = "";
  for (const event of asset.statusEvents) {
    const at = clean(event.at).slice(0, 10);
    if (at > latest) latest = at;
  }
  return latest;
}

export function watchedFacts(asset: IpAsset, owner?: string | undefined): WatchedFacts {
  return {
    status: asset.status,
    // The register's own words, normalized for whitespace only — the wording is
    // the signal, so nothing else about it may be smoothed away.
    nativeStatus: clean(asset.nativeStatuses[0]?.value).replace(/\s+/g, " ").toUpperCase(),
    // Normalized, so "APPLE INC." becoming "Apple Inc." is not an assignment.
    owner: normalizeOwnerName(clean(owner)),
    registrationNumber: clean(asset.registrationNumber).replace(/[^0-9A-Za-z]/g, ""),
    publicationNumber: clean(asset.publicationNumber).replace(/[^0-9A-Za-z]/g, ""),
    registrationDate: clean(asset.registrationDate).slice(0, 10),
    statusChangedOn: latestEventDate(asset),
  };
}

/**
 * The facts as one comparable string.
 *
 * Deliberately READABLE rather than hashed. A digest nobody can read is a
 * digest nobody can debug, and an operator looking at a row that keeps firing
 * should be able to see which field is moving. It is short enough to store.
 */
export function fingerprint(facts: WatchedFacts): string {
  return [
    facts.status,
    facts.nativeStatus,
    facts.owner,
    facts.registrationNumber,
    facts.publicationNumber,
    facts.registrationDate,
    facts.statusChangedOn,
  ].join("|");
}

export const fingerprintOf = (asset: IpAsset, owner?: string | undefined): string =>
  fingerprint(watchedFacts(asset, owner));

/** Reads a stored fingerprint back. Returns nothing for one it cannot parse. */
export function readFingerprint(stored: string | undefined): WatchedFacts | undefined {
  if (!stored) return undefined;
  const parts = stored.split("|");
  if (parts.length !== 7) return undefined;
  return {
    status: parts[0] as AssetStatus,
    nativeStatus: parts[1] ?? "",
    owner: parts[2] ?? "",
    registrationNumber: parts[3] ?? "",
    publicationNumber: parts[4] ?? "",
    registrationDate: parts[5] ?? "",
    statusChangedOn: parts[6] ?? "",
  };
}

/**
 * What moved, in one sentence a notification can carry.
 *
 * IT NAMES THE FACT AND NEVER INTERPRETS IT. "Registered" is a status the
 * register published; "your mark is now protected" is a legal conclusion on
 * evidence prop does not hold, and § Out of scope forbids exactly that. The
 * same rule that keeps `describeLandscape` from saying a name is free.
 *
 * The status change LEADS when there is one, because it is the event people
 * watch for. Everything else is listed after it, and a change prop cannot
 * describe still says something — "the register updated this record" is true
 * and is better than a notification with no words in it.
 */
export function describeChange(before: string | undefined, after: string): string | undefined {
  const was = readFingerprint(before);
  const now = readFingerprint(after);
  if (!was || !now || before === after) return undefined;

  const moves: string[] = [];

  if (was.status !== now.status) {
    moves.push(`Status moved from ${statusLabel(was.status)} to ${statusLabel(now.status)}.`);
  } else if (was.nativeStatus !== now.nativeStatus && now.nativeStatus) {
    /*
      ONLY WHEN THE BUCKET DID NOT MOVE. Saying "now registered" and then "the
      register now records REGISTERED" is the same fact twice, which is the
      duplicate-name defect the profile header already paid for.
    */
    moves.push(`The register now records it as ${sentenceCase(now.nativeStatus)}.`);
  }

  if (!was.registrationNumber && now.registrationNumber) {
    moves.push(`It now carries registration number ${now.registrationNumber}.`);
  } else if (was.registrationNumber !== now.registrationNumber && now.registrationNumber) {
    moves.push(`Its registration number is now ${now.registrationNumber}.`);
  }

  if (!was.publicationNumber && now.publicationNumber) {
    moves.push(`It has published as ${now.publicationNumber}.`);
  }

  /*
    AN OWNER CHANGE IS NAMED AS A RECORD CHANGE, NOT AS A SALE. prop compares
    normalized owner keys and knows only that the register now records somebody
    else — not that anything was assigned, and not to whom, since the key is not
    the spelling. The reader opens the record for that.
  */
  if (was.owner !== now.owner && now.owner) {
    moves.push("The recorded owner changed.");
  }

  if (moves.length === 0 && was.registrationDate !== now.registrationDate) {
    moves.push("Its registration date changed.");
  }

  return moves.length > 0 ? moves.join(" ") : "The register updated this record.";
}

/** "SECTION 8 ACCEPTED" -> "Section 8 accepted". */
function sentenceCase(shouted: string): string {
  const lower = shouted.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
