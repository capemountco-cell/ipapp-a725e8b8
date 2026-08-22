/**
 * "Does this company hold this mark?" — the pure half.
 *
 * WHY THIS EXISTS. Not every uploaded image is a logo, and the commonest thing
 * people actually paste is a screenshot. A TechCrunch article headed "Meta
 * brings Pocket, an app that lets you vibe-code and share games" carries a real
 * IP question in plain text: does Meta hold a US mark reading POCKET? prop's
 * first answer was to hunt for design codes in a page of body text and report
 * that USPTO's manual had no code for what it saw — true, and an answer to a
 * question nobody asked.
 *
 * The question the picture DOES ask needs no design code at all. It needs the
 * brand name, the company name, and the register — all three of which prop
 * already has.
 *
 * WHAT IT ANSWERS, AND WHAT IT REFUSES TO. It reports who the register records
 * as owning marks reading that text, and whether the named company is among
 * them. It does NOT say the company has no rights: unregistered and common-law
 * rights are invisible here, a mark may be held through a subsidiary under
 * another name, and a licence does not appear in the register at all. "No
 * recorded mark" and "no rights" are different sentences and only the first is
 * one prop can write.
 */
import type { IpAsset } from "@/domain/types";

/** One name the image supplied, and the company it was written beside. */
export interface MarkQuestion {
  /** The brand or product name read out of the image. */
  brand: string;
  /**
   * The organization the image associated it with, when one was legible.
   * Absent when the picture named a product and no company.
   */
  claimedOwner?: string | undefined;
}

export interface MarkHolding extends MarkQuestion {
  /** Canonical assets whose mark text matches the brand. */
  assets: IpAsset[];
  /** Distinct recorded owners across those assets, as the register states them. */
  owners: string[];
  /**
   * How well the recorded owners answer to the claimed name.
   *
   * `undefined` when the image named no company, which is different from
   * `"none"` — one is a question prop was not asked, the other is a question it
   * asked and answered.
   */
  claimedOwnerMatch?: OwnerMatch | undefined;
  /** Recorded owners that merely START with the claimed name, when any do. */
  nearOwners?: string[] | undefined;
  /** Set when this one lookup failed while others succeeded. */
  error?: string | undefined;
}

/**
 * How well a recorded owner answers to the name the image gave.
 *
 * THREE STATES, NOT A BOOLEAN, and that is the honest shape. A screenshot says
 * "Meta"; the register holds "Meta Platforms, Inc." and also "Meta Materials
 * Inc.". Both begin with the word. One is the company the article meant and the
 * other is a different business entirely, and NOTHING IN THE NAME DECIDES IT.
 *
 * A boolean forces a guess, and the wrong guess is the worst output this
 * feature could produce: a confident "yes, they hold it" naming an unrelated
 * company. So a prefix match is reported as POSSIBLE and named, and the reader
 * resolves it — the same rule entity resolution already follows when it offers
 * candidates instead of merging companies that share a word.
 */
export type OwnerMatch = "exact" | "possible" | "none";

export function matchOwner(
  recorded: string,
  claimed: string,
  normalize: (s: string) => string,
): OwnerMatch {
  const a = normalize(recorded);
  const b = normalize(claimed);
  if (!a || !b) return "none";
  if (a === b) return "exact";

  // Word-boundary prefix in either direction: "meta" against "meta platforms".
  // Anchored, so "meta" never reaches "metabolic" and "pocket" never reaches
  // "pocketbook" — but a genuine prefix is still only a MAYBE.
  return a.startsWith(`${b} `) || b.startsWith(`${a} `) ? "possible" : "none";
}

/** The strongest match across every recorded owner. */
export function bestMatch(
  owners: readonly string[],
  claimed: string,
  normalize: (s: string) => string,
): OwnerMatch {
  let best: OwnerMatch = "none";
  for (const owner of owners) {
    const match = matchOwner(owner, claimed, normalize);
    if (match === "exact") return "exact";
    if (match === "possible") best = "possible";
  }
  return best;
}

/**
 * The sentence prop puts on screen for one holding.
 *
 * Every branch states what the REGISTER records and stops there. None of them
 * says a company does or does not own a brand: that is a legal conclusion, and
 * § Out of scope governs it.
 */
export function describeHolding(holding: MarkHolding): string {
  const { brand, claimedOwner, assets, owners } = holding;

  if (holding.error) {
    return `The register could not be searched for “${brand}”, so nothing here is a finding about it.`;
  }

  if (assets.length === 0) {
    return `No US mark reading “${brand}” was found in the register. That is a search result, not a finding that the name is free: unregistered and common-law rights do not appear here.`;
  }

  const count = `${String(assets.length)} US mark${assets.length === 1 ? "" : "s"}`;

  if (!claimedOwner) {
    return `${count} reading “${brand}” ${assets.length === 1 ? "is" : "are"} recorded, held by ${listOwners(owners)}.`;
  }

  const verb = assets.length === 1 ? "is" : "are";

  if (holding.claimedOwnerMatch === "exact") {
    return `${count} reading “${brand}” ${verb} recorded, and ${claimedOwner} is among the recorded owners.`;
  }

  /*
   * The state a boolean would have had to guess at. A name that merely starts
   * the same way may be the company or may be an unrelated business, and prop
   * says which owners are in question rather than deciding for the reader.
   */
  if (holding.claimedOwnerMatch === "possible") {
    return `${count} reading “${brand}” ${verb} recorded. None is held under exactly “${claimedOwner}”, but ${listOwners(holding.nearOwners ?? [])} begins with it — which may or may not be the same company. prop does not resolve that from a name alone.`;
  }

  return `${count} reading “${brand}” ${verb} recorded, and no recorded owner matches ${claimedOwner} — they are held by ${listOwners(owners)}. A mark can still be held through a subsidiary under another name, or licensed, and neither shows here.`;
}

/** "A", "A and B", "A, B and 4 others". */
function listOwners(owners: readonly string[]): string {
  if (owners.length === 0) return "an owner the register does not name";
  if (owners.length === 1) return owners[0] ?? "";
  if (owners.length === 2) return `${owners[0] ?? ""} and ${owners[1] ?? ""}`;
  return `${owners[0] ?? ""}, ${owners[1] ?? ""} and ${String(owners.length - 2)} other${owners.length === 3 ? "" : "s"}`;
}

/**
 * The questions worth asking from one image reading.
 *
 * Every brand is paired with ONE organization. A page naming several companies
 * cannot be untangled from pixels, so prop pairs on the most prominent and says
 * so on screen rather than guessing at a mapping.
 *
 * A legible web address is a SECOND source for that name, through the same
 * deterministic rule the search box uses for a typed URL: the registrable
 * domain names a company, `techcrunch.com` → `techcrunch`.
 *
 * It is only a FALLBACK, and the ordering is the whole point. A name written in
 * the page beats a domain in the address bar, because the domain names the
 * PUBLISHER and the article is about somebody else — pairing "Pocket" with
 * TechCrunch instead of Meta would ask the register a question nobody had.
 *
 * The URL is READ, never fetched. Retrieving the page would be scraping.
 */
export function questionsFrom(
  reading: {
    brands: readonly string[];
    organizations: readonly string[];
    sourceUrl?: string | undefined;
  },
  companyFromUrl?: (url: string) => string | undefined,
): MarkQuestion[] {
  const owner =
    reading.organizations[0] ??
    (reading.sourceUrl && companyFromUrl ? companyFromUrl(reading.sourceUrl) : undefined);

  return (
    reading.brands
      .map((brand) => brand.trim())
      .filter(Boolean)
      // A brand that IS the company name asks nothing useful: "does Meta hold a
      // mark reading Meta" is a question the picture did not raise.
      .filter((brand) => brand.toLowerCase() !== (owner ?? "").toLowerCase())
      .map((brand) => (owner ? { brand, claimedOwner: owner } : { brand }))
  );
}
