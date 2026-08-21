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
import { LIVE_ONLY_NOTES, demoDataEnabled } from "../data-mode";

export interface SourceStatus {
  /** What the app as a whole can currently reach. */
  mode: SourceMode;
  usptoPatents: boolean;
  usptoTrademarkStatus: boolean;
  entityResolution: boolean;
  /** Trademark discovery through the third-party index. True with no key. */
  trademarkIndex: boolean;
  /** False when `VITE_DEMO_DATA=off` — nothing seeded is shown at all. */
  demoData: boolean;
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
  trademarkIndex: false,
  demoData: true,
  notes: ["No live source is configured. Every record shown is seeded demo data."],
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
 * The rule every line has to obey: never describe a source as seeded when it is
 * live, and never describe one as searched when it is not. Getting this
 * backwards is worse than saying nothing — a user reading "trademark records
 * are seeded demo data" beside 53 real marks has been told their results are
 * fictional.
 */
export function sourceNotes(caps: SourceCapabilityFlags, demoData: boolean): string[] {
  const notes: string[] = [];

  if (demoData) {
    // Trademarks need no credential, so they are live in every configuration.
    notes.push(LIVE_ONLY_NOTES.trademarks);

    notes.push(
      caps.usptoPatents
        ? "US patent applications and recorded assignments are live from the USPTO Open Data Portal."
        : "USPTO patent search is not configured — patent records are seeded demo data.",
    );

    notes.push(LIVE_ONLY_NOTES.international);
    notes.push(
      "Seeded demo entities are offered alongside live ones. Every card and record states which it is.",
    );
    return notes;
  }

  // Live-only: nothing seeded fills a gap, so every gap is named outright.
  notes.push(
    caps.usptoPatents
      ? "US patent applications and recorded assignments: live from USPTO."
      : "USPTO patent search is not configured and seeded data is switched off, so no patent records can be retrieved at all.",
  );
  notes.push(LIVE_ONLY_NOTES.trademarks);
  notes.push(LIVE_ONLY_NOTES.international);
  notes.push(LIVE_ONLY_NOTES.entities);

  return notes;
}

export const getSourceStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<SourceStatus> => {
    const { capabilities } = await import("./credentials.server");
    const caps = capabilities();

    return {
      // Trademarks are live unconditionally, so with seeded data also on the
      // app is always mixed rather than purely demo.
      mode: demoDataEnabled ? "mixed" : "live",
      usptoPatents: caps.usptoPatents,
      usptoTrademarkStatus: caps.usptoTrademarkStatus,
      entityResolution: caps.entityResolution,
      trademarkIndex: caps.trademarkIndex,
      demoData: demoDataEnabled,
      notes: sourceNotes(caps, demoDataEnabled),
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
