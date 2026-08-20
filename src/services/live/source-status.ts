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
import type { Candidate, IpProfile, SourceMode } from "@/domain/types";

export interface SourceStatus {
  /** What the app as a whole can currently reach. */
  mode: SourceMode;
  usptoPatents: boolean;
  usptoTrademarkStatus: boolean;
  entityResolution: boolean;
  /**
   * Why IP records are still seeded even when a key is present. Surfaced so the
   * limitation is visible in the product, not buried in a README.
   */
  notes: string[];
}

export const DEMO_ONLY_STATUS: SourceStatus = {
  mode: "demo",
  usptoPatents: false,
  usptoTrademarkStatus: false,
  entityResolution: false,
  notes: ["No live source is configured. Every record shown is seeded demo data."],
};

export const getSourceStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<SourceStatus> => {
    const { capabilities } = await import("./credentials.server");
    const caps = capabilities();

    const notes: string[] = [];
    if (!caps.usptoPatents) {
      notes.push("USPTO patent search is not configured — patent records are seeded demo data.");
    }
    if (!caps.usptoTrademarkStatus) {
      notes.push("USPTO TSDR is not configured — trademark records are seeded demo data.");
    }
    if (!caps.entityResolution) {
      notes.push("Entity resolution is not configured — candidates come from the seeded dataset.");
    }

    // Stated regardless of configuration, because no key removes it.
    notes.push(
      "USPTO publishes no API that lists a company's trademarks from an owner name, so trademark portfolios cannot be assembled live from the official register.",
    );

    return {
      // Configuration alone never makes a profile live — a profile is live only
      // if live records went into it. "mixed" here means the app can reach a
      // live register but still ships seeded data for what it cannot.
      mode: caps.usptoPatents ? "mixed" : "demo",
      usptoPatents: caps.usptoPatents,
      usptoTrademarkStatus: caps.usptoTrademarkStatus,
      entityResolution: caps.entityResolution,
      notes,
    };
  },
);

/**
 * Live applicant candidates from the USPTO register.
 *
 * Returns an empty list rather than throwing when USPTO is unconfigured or
 * unreachable, so search degrades to the seeded dataset instead of breaking.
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
