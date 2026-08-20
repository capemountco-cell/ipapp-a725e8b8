/**
 * React Query bindings for the integration ports.
 *
 * Components never import the demo adapter directly — they go through these
 * hooks, so swapping `demoSource` for a live adapter is a one-line change here.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Candidate, IpAsset, IpProfile } from "@/domain/types";
import { demoDataEnabled } from "@/services/data-mode";
import { demoSource, searchSimilarMarks } from "@/services/demo-source";
import type { SourceStatus } from "@/services/live/source-status";
import {
  DEMO_ONLY_STATUS,
  getLiveProfile,
  getSourceStatus,
  searchLiveCandidates,
} from "@/services/live/source-status";
import { isLiveEntityId } from "@/services/live/uspto-patents";
import { markRefreshed } from "@/services/store";

const source = demoSource;

export const profileKey = (entityId: string) => ["profile", entityId] as const;

/**
 * "Not found" is a legitimate answer, so queries resolve to `null` rather than
 * `undefined` — React Query treats an undefined result as a query-function bug.
 * An empty id means no selection has been made yet, so the query stays idle.
 */
export function useProfile(entityId: string) {
  return useQuery<IpProfile | null>({
    queryKey: profileKey(entityId),
    // Live entity ids are namespaced, so the branch is unambiguous: a live
    // profile is assembled on the server (where the credential lives) and a
    // seeded one stays in the browser.
    queryFn: async () => {
      if (isLiveEntityId(entityId)) return await getLiveProfile({ data: entityId });
      // In live-only mode a seeded id resolves to nothing, exactly as an
      // unknown company would. The route's not-found state explains it.
      if (!demoDataEnabled) return null;
      return (await source.profile(entityId)) ?? null;
    },
    enabled: entityId.length > 0,
    staleTime: 60_000,
  });
}

/**
 * One record.
 *
 * A live asset only exists inside its applicant's portfolio — the register has
 * no "fetch one application by prop's canonical id" endpoint — so the owning
 * entity must be supplied to find it. Links from a live profile carry it as the
 * `from` search param; a bare deep link falls back to the seeded dataset.
 */
export function useAsset(assetId: string, fromEntityId?: string | undefined) {
  return useQuery<IpAsset | null>({
    queryKey: ["asset", assetId, fromEntityId ?? ""],
    queryFn: async () => {
      if (fromEntityId && isLiveEntityId(fromEntityId)) {
        const profile = await getLiveProfile({ data: fromEntityId });
        return profile?.assets.find((a) => a.id === assetId) ?? null;
      }
      if (!demoDataEnabled) return null;
      return (await source.asset(assetId)) ?? null;
    },
    enabled: assetId.length > 0,
    staleTime: 60_000,
  });
}

/**
 * Candidates from the live register first, then the seeded dataset.
 *
 * Both are offered rather than one replacing the other: the seeded entities are
 * what make the demo walkthrough work, and live applicants are real. Each card
 * states which it is, so they cannot be confused.
 */
export function useCandidates(query: string) {
  return useQuery<Candidate[]>({
    queryKey: ["candidates", query],
    queryFn: async () => {
      const [live, demo] = await Promise.all([
        searchLiveCandidates({ data: query }).catch(() => [] as Candidate[]),
        demoDataEnabled ? source.entities.resolve(query) : Promise.resolve([] as Candidate[]),
      ]);
      return [...live, ...demo];
    },
    enabled: query.trim().length > 0,
    staleTime: 60_000,
  });
}

export function useSearchExamples() {
  return useQuery({
    queryKey: ["search-examples", demoDataEnabled],
    // The seeded examples only work against seeded data; offering them in
    // live-only mode would send every first search to a dead end.
    queryFn: () => (demoDataEnabled ? source.entities.examples() : []),
    staleTime: Infinity,
  });
}

/**
 * Re-runs the demo research pipeline for an entity and stamps a new
 * "last checked" time. A live adapter would re-query the registers here.
 */
export function useRefreshProfile() {
  const queryClient = useQueryClient();
  return async (entityId: string) => {
    markRefreshed(entityId);
    await queryClient.invalidateQueries({ queryKey: profileKey(entityId) });
  };
}

/**
 * Similar seeded marks for the registration flow's preliminary summary.
 * Not a clearance search.
 */
export function useSimilarMarks(mark: string) {
  return useQuery<IpAsset[]>({
    queryKey: ["similar-marks", mark, demoDataEnabled],
    // No trademark index is connected, so live-only mode has nothing to compare
    // against. The step says so rather than returning a reassuring empty list.
    queryFn: () => (demoDataEnabled ? searchSimilarMarks(mark) : []),
    enabled: mark.trim().length >= 2,
    staleTime: 60_000,
  });
}

/**
 * Which live sources are configured on the server.
 *
 * Used by screens that show no records of their own (home, saved, register) and
 * therefore cannot derive provenance from the data in front of them. Returns
 * booleans only — never a credential.
 */
export function useSourceStatus() {
  return useQuery<SourceStatus>({
    queryKey: ["source-status"],
    queryFn: () => getSourceStatus(),
    staleTime: Infinity,
    // A failed status check must not imply live data.
    placeholderData: DEMO_ONLY_STATUS,
  });
}

/**
 * One-off profile fetch for imperative handlers (exports, refreshes).
 *
 * Branches on the id the same way `useProfile` does — a saved live entity must
 * export live records, not fail to resolve against the seeded dataset.
 */
export const loadProfile = async (entityId: string): Promise<IpProfile | undefined> => {
  if (isLiveEntityId(entityId)) return (await getLiveProfile({ data: entityId })) ?? undefined;
  return demoDataEnabled ? source.profile(entityId) : undefined;
};

export const adapterMeta = source.meta;
