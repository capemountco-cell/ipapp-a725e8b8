/**
 * Reports which live sources are configured, for the UI to label honestly.
 *
 * The credential module is imported DYNAMICALLY inside the handler rather than
 * at the top of this file. `createServerFn` strips the handler body from the
 * client bundle, but a static top-level import of a server-only module would
 * still pull it into the client module graph. A dynamic import inside the
 * handler cannot.
 *
 * Nothing here returns a secret — only booleans and human-readable labels.
 */
import { createServerFn } from "@tanstack/react-start";
import type { Candidate, IpAsset, IpProfile } from "@/domain/types";

/**
 * What each source can and cannot reach, stated wherever a screen would
 * otherwise show nothing. An empty result has to read as a coverage limit, not
 * as a finding about the register.
 */
export const SOURCE_NOTES = {
  trademarks:
    "US trademarks are searched through a third-party index of the USPTO register, because USPTO publishes no owner-name trademark search of its own. Each mark links to TSDR for verification, and completeness depends on that index — the count is a floor, not a guaranteed total.",
  international:
    "EUIPO, UKIPO and WIPO are not connected. Only US records are searched, so cross-border counterparts are invisible here rather than absent.",
  entities:
    "Entities are resolved from owners recorded on US patents and trademarks, including by mark text — so searching a brand can find the company behind it. A company with no US filings of either kind will not appear.",
} as const;

export interface SourceStatus {
  /** What the app as a whole can currently reach. */
  usptoPatents: boolean;
  usptoTrademarkStatus: boolean;
  entityResolution: boolean;
  /** Trademark discovery through the third-party index. True with no key. */
  trademarkIndex: boolean;
  /**
   * What each source can and cannot reach. Surfaced so the
   * limitation is visible in the product, not buried in a README.
   */
  notes: string[];
}

/**
 * The fallback when the status check itself fails. Everything reads as
 * unavailable, because a failed check is not evidence a source is up.
 */
export const UNCONFIGURED_STATUS: SourceStatus = {
  usptoPatents: false,
  usptoTrademarkStatus: false,
  entityResolution: false,
  trademarkIndex: false,
  notes: ["Source availability could not be checked."],
};

/** Which live sources are configured, as the UI needs to describe them. */
export interface SourceCapabilityFlags {
  usptoPatents: boolean;
  usptoTrademarkStatus: boolean;
  entityResolution: boolean;
  trademarkIndex: boolean;
}

/**
 * The disclosure lines, as a pure function so they can be tested.
 *
 * The rule every line obeys: never describe a source as searched when it was
 * not, and never as unavailable when it is live. There is no seeded data to
 * fall back on, so a source that is down means records genuinely missing — and
 * the reader has to be told which.
 */
export function sourceNotes(caps: SourceCapabilityFlags): string[] {
  const notes: string[] = [];

  notes.push(
    caps.usptoPatents
      ? "US patent applications and recorded assignments are live from the USPTO Open Data Portal."
      : "USPTO patent search is not configured, so no patent records can be retrieved. A patent count of zero means not checked, not none.",
  );
  notes.push(SOURCE_NOTES.trademarks);
  notes.push(SOURCE_NOTES.international);
  notes.push(SOURCE_NOTES.entities);

  return notes;
}

export const getSourceStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<SourceStatus> => {
    const { capabilities } = await import("./credentials.server");
    const caps = capabilities();

    return {
      usptoPatents: caps.usptoPatents,
      usptoTrademarkStatus: caps.usptoTrademarkStatus,
      entityResolution: caps.entityResolution,
      trademarkIndex: caps.trademarkIndex,
      notes: sourceNotes(caps),
    };
  },
);

/**
 * Live applicant candidates from the USPTO register.
 *
 * Returns an empty list rather than throwing when USPTO is unconfigured or
 * unreachable. There is nothing to fall back to, so the caller renders the
 * "nothing matched" panel, which states that only US registers were searched
 * rather than implying the entity holds no IP.
 */
export const searchLiveCandidates = createServerFn({ method: "GET" })
  .inputValidator((query: string) => query)
  .handler(async ({ data: query }): Promise<Candidate[]> => {
    const { capabilities } = await import("./credentials.server");
    if (!capabilities().usptoPatents) return [];

    try {
      const { resolveLiveCandidates } = await import("./live-source.server");
      return await resolveLiveCandidates(query);
    } catch (error) {
      console.error("live candidate search failed", error);
      return [];
    }
  });

/** A full profile for a live applicant entity, or null when unavailable. */
export const getLiveProfile = createServerFn({ method: "GET" })
  .inputValidator((entityId: string) => entityId)
  .handler(async ({ data: entityId }): Promise<IpProfile | null> => {
    const { capabilities } = await import("./credentials.server");
    if (!capabilities().usptoPatents) return null;

    const { buildLiveProfile } = await import("./live-source.server");
    return (await buildLiveProfile(entityId)) ?? null;
  });

/**
 * Marks resembling a proposed one, for the registration flow's preliminary
 * summary.
 *
 * Returns canonical assets so the same components render them. An empty result
 * here is a real empty result from the index — the caller states plainly that
 * this is not a clearance search.
 */
export const searchSimilarMarks = createServerFn({ method: "GET" })
  .inputValidator((mark: string) => mark)
  .handler(async ({ data: mark }): Promise<IpAsset[]> => {
    try {
      const { searchMarkText } = await import("./tm-vendor.server");
      const { canonicalize } = await import("../canonicalize");

      const records = await searchMarkText(mark, new Date().toISOString());
      return canonicalize({ sourceRecords: records, owners: [], assignments: [] }).assets;
    } catch (error) {
      console.error("similar mark search failed", error);
      return [];
    }
  });
