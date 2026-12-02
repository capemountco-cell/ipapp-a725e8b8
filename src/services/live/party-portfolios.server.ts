/**
 * Each party's US trademark record, for a case page. Reads the register spine
 * through `readOwnerMarks`, the same retrieval `/owner/{slug}` uses, so a
 * party's count on a case page is the number its owner page opens to.
 *
 * MATCHED ON SPELLING, NEVER RESOLVED. "Maplebear Inc." on a docket reaches the
 * owner page for that spelling and no other — invariant 8. A party whose name
 * the register spells differently gets a search link instead of a guess.
 */
import { ownerSlug } from "@/services/seo/policy";
import { readOwnerMarks } from "./owner-marks.server";
import type { PartyPortfolio } from "./cases";

/** A docket can list dozens of parties; the page reads the first few. */
const MAX_PARTIES = 8;

export async function partyPortfolios(names: string[]): Promise<PartyPortfolio[]> {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))].slice(0, MAX_PARTIES);
  return Promise.all(
    unique.map(async (name): Promise<PartyPortfolio> => {
      const slug = ownerSlug(name);
      if (!slug) return { name, slug, outcome: "absent", count: 0, truncated: false, sample: [] };
      const result = await readOwnerMarks(slug).catch(() => undefined);
      if (!result)
        return { name, slug, outcome: "unavailable", count: 0, truncated: false, sample: [] };
      return {
        name,
        slug,
        outcome: result.outcome,
        count: result.marks.length,
        truncated: result.truncated,
        sample: result.marks.slice(0, 3).map((m) => ({ serial: m.serial, words: m.words })),
      };
    }),
  );
}
