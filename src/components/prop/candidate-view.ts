/**
 * Which resolution candidates lead, and which fold.
 *
 * Entity resolution is a substring match against two registers, so a common word
 * returns everyone who happens to use it: searching a brand returned nineteen
 * owners, presented as nineteen identical cards in register-count order. The one
 * the reader wanted was in there — occasionally not first — and the other
 * eighteen were companies that merely share a word.
 *
 * Nothing is discarded here. The weak matches are still offered, still
 * selectable, and counted on the control that reveals them, because prop's
 * position is that the user picks the entity and prop never combines unrelated
 * ones on its own. Ranking changes the order of that choice, not its contents.
 */
import type { Candidate } from "@/domain/types";

/**
 * How many weak matches lead when NOTHING matched strongly.
 *
 * A search like "Halcyon" is genuinely ambiguous — several unrelated companies
 * hold that name and none is an exact match — so there is no correct card to
 * promote. Showing a handful and counting the rest keeps the list honest without
 * opening with a wall.
 */
export const LEAD_LIMIT = 5;

const RANK: Record<Candidate["matchStrength"], number> = { high: 0, medium: 1, low: 2 };

export interface RankedCandidates {
  /** Shown immediately. */
  lead: Candidate[];
  /** Shown behind a counted disclosure. Never dropped. */
  rest: Candidate[];
}

/**
 * Splits candidates into the tier that leads and the tier that expands.
 *
 * `matchStrength` is assigned by the adapter from the owner key, not from a
 * similarity score: `high` means the register's own owner string normalizes to
 * exactly what was searched, `medium` that it starts with it. Those are facts
 * about the record, which is why they can decide ordering without prop making a
 * judgement about which company the reader meant.
 *
 * The sort is stable, so within a tier the registers' own ranking — by how much
 * IP each owner actually holds — is preserved.
 */
export function partitionCandidates(candidates: readonly Candidate[]): RankedCandidates {
  const ranked = [...candidates].sort((a, b) => RANK[a.matchStrength] - RANK[b.matchStrength]);
  const strong = ranked.filter((c) => c.matchStrength !== "low");
  const lead = strong.length > 0 ? strong : ranked.slice(0, LEAD_LIMIT);
  const leadIds = new Set(lead.map((c) => c.entityId));

  return { lead, rest: ranked.filter((c) => !leadIds.has(c.entityId)) };
}

/** The label on the disclosure that reveals the weak matches. */
export function restLabel(count: number, query: string): string {
  // Both the noun and the verb agree: "1 other owner mentions", "18 other
  // owners mention". A fold is only honest while the control counts what is
  // inside it, and a count of one is common enough to be worth getting right.
  return count === 1
    ? `1 other owner mentions “${query}”`
    : `${count} other owners mention “${query}”`;
}

/** What a search turned out to be about, once the registers have answered. */
export interface CompanyReading {
  /** The screen leads with the company and folds the mark landscape. */
  companySearch: boolean;
  /** The one company to open, when opening one is not a choice. */
  owner: Candidate | undefined;
}

/**
 * WHETHER A SEARCH IS ABOUT A COMPANY RATHER THAN A MARK.
 *
 * Two things can settle it, and neither is a guess.
 *
 * A LEGAL FORM is deterministic and known before a request goes out:
 * "Helion Energy, Inc." is an organisation and can be nothing else.
 * `readIntent` sets `organisation` and the screen leads with resolution rather
 * than announcing "No US mark has this name" above a card holding the
 * company's 30 patent applications.
 *
 * AN EMPTY LANDSCAPE settles it after the fact: a term no mark reads is not a
 * mark search whatever it looked like, so if exactly one company matched the
 * name exactly, that company is what was being asked about. `markCount` is
 * `undefined` while the walk is still running — an unfinished search must not
 * read as an empty one, which is § Live sources rule 6 in miniature.
 *
 * AND THAT SECOND HALF IS WHY THIS IS NOT SIMPLY "ONE STRONG CANDIDATE".
 * "Instagram" resolves to exactly one strong owner too — and 35 US marks read
 * it, 16 of them live, which is the answer somebody typing a brand word wants.
 * Sending every such search to a company profile would undo the oldest
 * correction on this screen (§ Searching a term, not a company).
 *
 * `owner` is set only when EXACTLY ONE candidate matched strongly. Two means
 * two companies and invariant 8 forbids choosing between them; one company
 * whose recorded name IS the name typed is not a choice, it is the answer.
 */
export function readCompanySearch(
  organisation: boolean,
  markCount: number | undefined,
  lead: readonly Candidate[],
): CompanyReading {
  const companySearch = organisation || markCount === 0;
  const strong = lead.filter((candidate) => candidate.matchStrength === "high");
  return {
    companySearch,
    owner: companySearch && strong.length === 1 ? strong[0] : undefined,
  };
}
