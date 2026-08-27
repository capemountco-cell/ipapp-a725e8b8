/**
 * Retrieving the EU marks that read a term. Server-only.
 *
 * THE SAME PHRASE RULE, A DIFFERENT REGISTER. `matchTerm` decides what "reads
 * this name" means and it decides it once, for every jurisdiction — EUIPO's
 * query is a substring match and deliberately over-fetches, exactly as
 * Markbase's fuzzy search does, so retrieval hands the pure module a superset
 * and the pure module counts. A register's query language does not get an
 * opinion about the product's definition.
 *
 * WHAT IS DIFFERENT IS THE DENOMINATOR, AND IT IS BETTER. Markbase's
 * `total_hits` saturates at exactly 1000, so a US landscape can state what it
 * counted and where it stopped but never how many exist. EUIPO returns a TRUE
 * `totalElements`, so "how many the register holds" and "how many Bird read"
 * are both knowable here and `truncated` is a fact rather than an inference.
 *
 * AND AN EU MARK IS ONE RIGHT ACROSS 27 MEMBER STATES, never the sum of the
 * national registers. A mark registered in France alone sits at INPI and never
 * appears. What this does carry beyond EUTMs is Madrid: an international
 * registration designating the EU takes effect as an EU right and arrives with
 * `markBasis: "INTERNATIONAL_TRADEMARK"`.
 */
import type { IpAsset } from "@/domain/types";
import { buildLandscape } from "../mark-landscape";
import type { EuLandscapeResult } from "../mark-landscape";

export async function searchEuLandscape(
  term: string,
  signal?: AbortSignal | undefined,
): Promise<EuLandscapeResult | undefined> {
  const query = term.trim();
  if (query.length < 2) return undefined;

  const { searchEuipoTerm } = await import("./euipo.server");
  const { canonicalize } = await import("../canonicalize");

  const search = await searchEuipoTerm(query, {
    entityId: "eu-landscape",
    ...(signal ? { signal } : {}),
  });
  // `undefined` is NOT-CHECKED — no credential, or the request never completed.
  // An unconfigured register reporting zero EU marks is the most misleading
  // thing this product could say. See § Live sources rule 6.
  if (!search) return undefined;

  const { assets } = canonicalize({ sourceRecords: search.records, owners: [], assignments: [] });

  /*
   * The owner as the register writes it. An asset carries a normalized owner
   * KEY, which is right for counting and unreadable on screen. Most EU rows
   * carry no name at all under client credentials, so this returns undefined
   * far more often than its US twin — which is reported, not hidden.
   */
  const nameByRecord = new Map(search.records.map((record) => [record.id, record.nativeOwnerName]));
  const ownerName = (asset: IpAsset): string | undefined => {
    for (const id of asset.sourceRecordIds) {
      const name = nameByRecord.get(id)?.trim();
      if (name) return name;
    }
    return undefined;
  };

  const landscape = buildLandscape(query, assets, ownerName);

  return {
    ...landscape,
    /*
     * `truncated` is a FACT here rather than an inference: EUIPO said how many
     * matched, so "Bird read fewer than exist" is something the register
     * itself reported. `cappedByProp` is the other half — the page cap stopped
     * the walk — and either one means the count below is partial.
     */
    truncated: search.coverage.truncated || search.cappedByProp,
    retrieved: search.coverage.retrieved,
    total: search.coverage.total,
    unattributed: search.unattributed,
  };
}
