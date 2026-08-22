/**
 * "Does this company hold this mark?" — the requests.
 *
 * One `/search` per brand against the trademark index, canonicalized through
 * the same pipeline as every other record so the assets that come back are the
 * same shape the rest of prop renders. No new source and no new credential: the
 * index answers on its open tier.
 *
 * See `mark-holders.ts` for what this answers and, more importantly, what it
 * refuses to.
 */
import type { MarkHolding, MarkQuestion } from "./mark-holders";
import { bestMatch, matchOwner } from "./mark-holders";

/**
 * How many brands one image may spend a search on.
 *
 * Bounded because a screenshot of a busy page names plenty, each costs a
 * request against a metered index, and the reader asked about a picture rather
 * than about every word in it.
 */
export const HOLDER_LIMITS = { questions: 3 } as const;

/**
 * Looks up who the register records as holding each brand.
 *
 * Sequential, like every other loop against this index: firing three at once to
 * save a second is not a trade worth making against a rate limit, and a 429
 * turns a partial answer into a wrong one.
 */
export async function findMarkHolders(
  questions: readonly MarkQuestion[],
  signal?: AbortSignal | undefined,
): Promise<MarkHolding[]> {
  const { searchMarkText } = await import("./markbase.server");
  const { canonicalize } = await import("../canonicalize");
  const { normalizeOwnerName } = await import("../normalize");

  const out: MarkHolding[] = [];
  const retrievedAt = new Date().toISOString();

  for (const question of questions.slice(0, HOLDER_LIMITS.questions)) {
    try {
      const records = await searchMarkText(question.brand, retrievedAt, signal);

      /*
       * The index matches mark text as a SUBSTRING, so a search for "Pocket"
       * returns "Pocket Rocket" and "Pocketbook" too. Kept only where the mark
       * text carries the brand as a WHOLE WORD — otherwise the count on screen
       * answers a broader question than the one asked, and reads as though more
       * parties hold the name than really do.
       */
      const wanted = question.brand.trim().toLowerCase();
      const matching = records.filter((record) => {
        const title = record.title.trim().toLowerCase();
        return title === wanted || title.startsWith(`${wanted} `) || title.endsWith(` ${wanted}`);
      });

      const { assets } = canonicalize({ sourceRecords: matching, owners: [], assignments: [] });

      /*
       * Owner names come from the RECORDS, not the canonical assets: an asset
       * carries a normalized owner KEY, and the register's own spelling is what
       * a reader needs to recognise a company.
       */
      const owners = [
        ...new Set(matching.map((record) => record.nativeOwnerName.trim()).filter(Boolean)),
      ];

      out.push({
        ...question,
        assets,
        owners,
        ...(question.claimedOwner
          ? {
              claimedOwnerMatch: bestMatch(owners, question.claimedOwner, normalizeOwnerName),
              // Named, so a "possible" on screen says WHICH owners are in
              // question rather than leaving the reader to guess.
              nearOwners: owners.filter(
                (owner) =>
                  matchOwner(owner, question.claimedOwner ?? "", normalizeOwnerName) === "possible",
              ),
            }
          : {}),
      });
    } catch (error) {
      // Named and kept, never dropped. A brand whose lookup failed is a hole,
      // and a hole reported as "no marks found" is the misreport this codebase
      // exists to avoid.
      out.push({
        ...question,
        assets: [],
        owners: [],
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  return out;
}
