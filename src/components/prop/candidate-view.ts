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
