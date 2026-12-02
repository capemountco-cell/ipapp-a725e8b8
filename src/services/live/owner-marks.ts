/**
 * Every US mark whose recorded owner reads one spelling — the data behind
 * `/owner/{slug}`.
 *
 * WHY THIS PAGE EXISTS. A record page is a leaf: it had one way out, a search.
 * A search engine reaches records by following links, and Justia's portfolio
 * pages are how it walks from one mark to the other forty a company holds. This
 * is that page, built from the register spine (`prop_marks`, USPTO's own bulk
 * data) rather than the metered index, so a crawler walking it costs nothing.
 *
 * IT IS A SPELLING, NOT AN ENTITY. "Marks whose owner field reads APPLE INC."
 * is a fact Bird can state exactly; "Apple's trademarks" is a resolution across
 * spellings and companies, which entity resolution does and which is offered
 * from the page rather than asserted by it. Invariant 8: `ownerSlug` folds case
 * and punctuation and keeps the legal form, so two companies never share one.
 */
import { createServerFn } from "@tanstack/react-start";
import type { AssetStatus } from "@/domain/types";

export interface OwnerMark {
  serial: string;
  words: string;
  status: AssetStatus;
  filingDate?: string | undefined;
  classes: string[];
}

export interface OwnerMarksResult {
  /**
   * `found` — at least one mark. `absent` — the spine answered and holds none
   * under this spelling. `unavailable` — the spine could not be read, which is
   * NOT "this owner holds nothing" (§ Live sources rule 6).
   */
  outcome: "found" | "absent" | "unavailable";
  slug: string;
  /** The commonest spelling among the matched rows, as the register writes it. */
  owner?: string | undefined;
  marks: OwnerMark[];
  /** True when retrieval hit its row cap, so the list is a part of the whole. */
  truncated: boolean;
  /** The stalest row's retrieval time — a copy is only as current as that. */
  retrievedAt?: string | undefined;
}

export const getOwnerMarks = createServerFn({ method: "GET" })
  .inputValidator((slug: string) => slug)
  .handler(async ({ data: slug }): Promise<OwnerMarksResult> => {
    const { readOwnerMarks } = await import("./owner-marks.server");
    return readOwnerMarks(slug);
  });
