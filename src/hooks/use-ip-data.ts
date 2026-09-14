/**
 * React Query bindings for the live adapters.
 *
 * Components never import an adapter directly — they go through these hooks, so
 * the credential path stays server-side and a new source is a change here only.
 *
 * Every record the app shows was retrieved from a
 * register, and a source that could not be reached is reported as unreachable
 * rather than filled in.
 */
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Candidate, IpAsset, IpProfile } from "@/domain/types";
import type { DesignSearchResult, MarkSuggestion } from "@/services/live/markbase";
import type { EuLandscapeResult, LandscapeResult } from "@/services/mark-landscape";
import type { ArticleSubjectOutcome } from "@/services/live/article-subject";
import type {
  AdvancedSearchInput,
  AdvancedSearchOutcome,
  BrandPatentResult,
  ArticleIdentifiers,
  MarkRecordResult,
  PatentDrawing,
  PatentRecordResult,
  PatentSubjectResult,
  SourceStatus,
} from "@/services/live/source-status";
import type { ProsecutionResult } from "@/services/live/tsdr-prosecution";
import type { OfficeActionResult } from "@/services/live/office-action";
import type { ActionReadingOutcome } from "@/services/live/office-action-reading";
import type { TtabResult } from "@/services/live/ttab";
import {
  UNCONFIGURED_STATUS,
  findDesignMatches,
  getLiveProfile,
  getMarkRecord,
  getProceedings,
  getProsecution,
  getOfficeAction,
  getOfficeActionReading,
  getPatentDrawing,
  readArticleIdentifiers,
  getPatentRecord,
  getSourceStatus,
  runAdvancedSearch,
  searchBrandPatents,
  searchPatentSubject,
  rankArticleSubject,
  searchLiveCandidates,
  searchEuLandscape,
  searchMarkLandscape,
  searchSimilarMarks,
  suggestMarkNames,
} from "@/services/live/source-status";
import { getSiteSettings } from "@/services/admin/admin";
import { DEFAULT_SETTINGS, type SiteSettings } from "@/services/admin/settings";
import { markRefreshed } from "@/services/store";

export const profileKey = (entityId: string) => ["profile", entityId] as const;

/**
 * "Not found" is a legitimate answer, so queries resolve to `null` rather than
 * `undefined` — React Query treats an undefined result as a query-function bug.
 * An empty id means no selection has been made yet, so the query stays idle.
 */
export function useProfile(entityId: string) {
  return useQuery<IpProfile | null>({
    queryKey: profileKey(entityId),
    queryFn: () => getLiveProfile({ data: entityId }),
    enabled: entityId.length > 0,
    staleTime: 60_000,
  });
}

/**
 * One record.
 *
 * An asset exists only inside its owner's portfolio — no register offers
 * "fetch one record by prop's canonical id" — so the owning entity must be
 * supplied to find it. Links carry it as the `from` search param.
 */
export function useAsset(assetId: string, fromEntityId?: string | undefined) {
  return useQuery<IpAsset | null>({
    queryKey: ["asset", assetId, fromEntityId ?? ""],
    queryFn: async () => {
      if (!fromEntityId) return null;
      const profile = await getLiveProfile({ data: fromEntityId });
      return profile?.assets.find((a) => a.id === assetId) ?? null;
    },
    enabled: assetId.length > 0 && !!fromEntityId,
    staleTime: 60_000,
  });
}

/**
 * Typeahead suggestions for the search box.
 *
 * `keepPreviousData` is what stops the list flickering empty between
 * keystrokes: without it every new query blanks the dropdown while its request
 * is in flight, so the suggestions strobe as the user types. Holding the last
 * result until the next arrives is honest here — it is a suggestion list, not a
 * count, and it is replaced the moment there is something better.
 *
 * Two characters minimum, matching the adapter. A one-letter query matches most
 * of a 14-million-record index and returns nothing useful for a whole request.
 */
export function useMarkSuggestions(query: string, enabled: boolean) {
  const term = query.trim();
  return useQuery<MarkSuggestion[]>({
    queryKey: ["mark-suggest", term],
    queryFn: () => suggestMarkNames({ data: term }),
    enabled: enabled && term.length >= 2,
    placeholderData: (previous) => previous,
    staleTime: 300_000,
  });
}

/**
 * An advanced search: several marks, or several serial numbers, with filters.
 *
 * A mutation rather than a query because it is a submission, not a view. It
 * costs one index request per mark and must run when the user asks for it
 * rather than whenever a component happens to mount.
 */
export function useAdvancedSearch() {
  return useMutation<AdvancedSearchOutcome, Error, AdvancedSearchInput>({
    mutationFn: (input) => runAdvancedSearch({ data: input }),
  });
}

/** Candidate owners, resolved from the registers themselves. */
export function useCandidates(query: string) {
  return useQuery<Candidate[]>({
    queryKey: ["candidates", query],
    queryFn: () => searchLiveCandidates({ data: query }),
    enabled: query.trim().length > 0,
    staleTime: 60_000,
  });
}

/** Re-queries the registers and stamps a new "last checked" time. */
export function useRefreshProfile() {
  const queryClient = useQueryClient();
  return async (entityId: string) => {
    markRefreshed(entityId);
    await queryClient.invalidateQueries({ queryKey: profileKey(entityId) });
  };
}

/**
 * Marks resembling a proposed one, from the live trademark index.
 *
 * A preliminary look at the register, NOT a clearance search: the index covers
 * US marks only, matches on mark text rather than on the similarity standards
 * an examiner applies, and cannot see common-law rights at all.
 */
export function useSimilarMarks(mark: string) {
  return useQuery<IpAsset[]>({
    queryKey: ["similar-marks", mark],
    queryFn: () => searchSimilarMarks({ data: mark }),
    enabled: mark.trim().length >= 2,
    staleTime: 60_000,
  });
}

/**
 * Every mark reading a term, with its status.
 *
 * The answer to "is this name taken?", which entity resolution was never
 * shaped to give: it resolves a term to COMPANIES, and for a brand word the
 * companies are mostly the fuzzy tail of the index's search. This runs beside
 * it rather than instead of it — a term can legitimately be both a mark and a
 * company, and prop does not have to guess which was meant.
 *
 * `staleTime` is short because a status can change the day a registration
 * issues, and this is the number a reader would act on.
 */
/**
 * Every EU mark reading the same term, retrieved beside the US ones.
 *
 * `null` is NOT-CHECKED — no EUIPO credential, or the request did not
 * complete — and the panel says so rather than showing a zero. A register Bird
 * never asked, reported as "no EU mark has this name", is the most misleading
 * thing this screen could say to somebody weighing a name across two
 * jurisdictions.
 *
 * Its own query key and its own count. An EU mark and a US mark are two rights
 * and are never added together — invariant 4, and the reason the two panels
 * sit side by side rather than merging into one figure.
 */
export function useEuLandscape(term: string) {
  return useQuery<EuLandscapeResult | null>({
    queryKey: ["eu-landscape", term],
    queryFn: () => searchEuLandscape({ data: term }),
    enabled: term.trim().length >= 2,
    staleTime: 60_000,
  });
}

export function useMarkLandscape(term: string) {
  return useQuery<LandscapeResult | null>({
    queryKey: ["mark-landscape", term],
    queryFn: () => searchMarkLandscape({ data: term }),
    enabled: term.trim().length >= 2,
    staleTime: 60_000,
  });
}

/**
 * Patents whose title contains a phrase.
 *
 * Runs only when the input NAMED patents — "iPod design patents" — because a
 * subject search on every ordinary name search would spend a rate-limited call
 * per keystroke-completed query to answer a question nobody asked. The reading
 * under the box already says the qualifier was seen; this is prop acting on it.
 *
 * `null` from the server is "prop could not look", which the panel states as
 * such rather than as an empty result.
 */
export function usePatentSubject(term: string, enabled: boolean) {
  return useQuery<PatentSubjectResult | null>({
    queryKey: ["patent-subject", term],
    queryFn: () => searchPatentSubject({ data: term }),
    enabled: enabled && term.trim().length >= 2,
    staleTime: 60_000,
  });
}

/**
 * The patents held by the company the register records as owning a brand.
 *
 * THE CHANNEL THAT ANSWERS "IPOD DESIGN PATENTS". A title search cannot: a US
 * design patent is titled by the article it covers, so Apple's are called
 * "Electronic device". The owner route goes around that, and the link it
 * follows is a filing — the trademark register records APPLE INC. on the marks
 * reading IPOD — rather than a model's recollection of who makes an iPod.
 *
 * THE OWNER COMES FROM THE LANDSCAPE ALREADY IN CACHE. `readBrandOwner` is
 * pure, so the caller decides whether one owner dominates and passes the name;
 * resolving it server-side would re-run a paged index walk for a figure the
 * reader can already see on the same screen. `enabled` is therefore false
 * whenever no owner dominates, which is prop declining to pick a company.
 */
export function useBrandPatents(
  owner: string | undefined,
  kind: "design" | "plant" | "utility" | undefined,
) {
  return useQuery<BrandPatentResult | null>({
    queryKey: ["brand-patents", owner ?? "", kind ?? ""],
    queryFn: () => searchBrandPatents({ data: { owner: owner ?? "", ...(kind ? { kind } : {}) } }),
    enabled: (owner ?? "").trim().length > 0,
    staleTime: 60_000,
  });
}

/**
 * A landscape per term, for a comma list.
 *
 * WHY A LIST IS A MARK SEARCH AND NOT A COMPANY SEARCH. It used to run
 * owner resolution and nothing else, so "icq, America online, aim" answered
 * with owners — three lists of companies, most of them the fuzzy tail of the
 * index's search. Nobody typing that is asking which corporation to open. They
 * typed brand words, lowercase, with no legal form, and the question written in
 * that input is whether those NAMES are taken.
 *
 * prop already held this rule for a single term — the landscape leads and
 * entity resolution follows — and the list branch simply never learned it. Same
 * shape as `useLogoBatch` and `research-lists`: a second path built beside the
 * first and left behind by every fix the first one got.
 *
 * `useQueries` de-duplicates by key, so a term repeated in one list is fetched
 * once and each term keeps its own result. They are never merged — combining
 * unrelated marks under one count is the thing prop does not do.
 */
export function useMarkLandscapes(terms: string[]) {
  return useQueries({
    queries: terms.map((term) => ({
      queryKey: ["mark-landscape", term],
      queryFn: () => searchMarkLandscape({ data: term }),
      enabled: term.trim().length >= 2,
      staleTime: 60_000,
    })),
  });
}

/**
 * Which of a pasted article address's names the piece is likely about.
 *
 * The one metered call the search box makes, so `enabled` is the whole shape of
 * this hook: it fires only once an ARTICLE address has actually been submitted
 * and produced more than one candidate. `staleTime: Infinity` because a URL's
 * ranking cannot change — the address is the entire input, and re-asking would
 * bill twice for a question with one answer.
 *
 * Failure is not an error state here. The handler falls back to prop's own
 * deterministic order and flags `degraded`, so the screen always has names to
 * offer and only ever loses the ranking.
 */
export function useArticleSubject(
  url: string,
  candidates: readonly string[],
  repeated: readonly string[],
) {
  return useQuery<ArticleSubjectOutcome>({
    queryKey: ["article-subject", url],
    queryFn: () =>
      rankArticleSubject({
        data: { url, candidates: [...candidates], repeated: [...repeated] },
      }),
    enabled: url.trim().length > 0 && candidates.length > 1,
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * Marks whose USPTO design classification resembles one mark's.
 *
 * `enabled` is the point of this hook's shape: the panel passes a serial only
 * once the reader opens it, because building a comparison pool costs several
 * requests against a metered index and most readers never ask.
 *
 * Long `staleTime` because the answer barely moves. Design classifications are
 * assigned once during examination and effectively never revised, so a result
 * from ten minutes ago is the same result.
 */
export function useDesignMatches(serial: string | undefined, enabled: boolean) {
  return useQuery<DesignSearchResult | undefined>({
    queryKey: ["design-matches", serial ?? ""],
    queryFn: () => findDesignMatches({ data: serial ?? "" }),
    enabled: enabled && !!serial?.trim(),
    staleTime: 10 * 60_000,
    // One retry only. The pool walk is several requests already, and a reader
    // waiting on a panel is better served by "this did not run" than by a
    // spinner that keeps trying.
    retry: 1,
  });
}

/**
 * One trademark record, by serial number — the record sheet's data.
 *
 * `enabled` carries the whole cost decision: a landscape can list dozens of
 * marks and each one is a row nobody has asked about yet, so the request is
 * made when a sheet OPENS and never on render. Fetching them up front would
 * spend a metered index request per row to fill a sheet most readers never
 * open.
 *
 * The result is cached by serial, so closing a sheet and reopening it — or
 * opening the same mark from the near-miss list further down — is free. A
 * register record is not a live figure; `staleTime` is long because a
 * prosecution status does not move between two taps.
 *
 * `retry: 1` for the reason `useDesignMatches` gives: a reader looking at a
 * sheet is better served by a stated gap than by a spinner that keeps trying,
 * and the four-state outcome has a sentence ready for exactly that.
 */
export function useMarkRecord(
  serial: string | undefined,
  enabled: boolean,
  /**
   * What a route loader already fetched on the server, if anything.
   *
   * `/mark/$serial` loads the record during SSR so its link-preview card can
   * name the mark. Without seeding, the page would then fetch the very same
   * record again the instant it hydrated — one wasted round trip on the one
   * page built to be opened from a message.
   */
  initialData?: MarkRecordResult,
) {
  return useQuery<MarkRecordResult>({
    queryKey: ["mark-record", serial ?? ""],
    queryFn: () => getMarkRecord({ data: serial ?? "" }),
    enabled: enabled && !!serial?.trim(),
    staleTime: 10 * 60_000,
    retry: 1,
    ...(initialData ? { initialData } : {}),
  });
}

/**
 * A mark's prosecution history — what the Office asked and what came back.
 *
 * `enabled` is the panel being OPEN, not the record being on screen. A
 * landscape of thirty rows would otherwise spend thirty requests answering a
 * question nobody asked, and this is the one panel whose whole content costs a
 * round trip.
 *
 * `staleTime: Infinity` because a prosecution history is a file's past: the
 * only thing that can change it is a new event, which is what the watch bell
 * on the same screen is for.
 */
export function useProsecution(serial: string | undefined, enabled: boolean) {
  return useQuery<ProsecutionResult>({
    queryKey: ["prosecution", serial ?? ""],
    queryFn: () => getProsecution({ data: serial ?? "" }),
    enabled: enabled && !!serial?.trim(),
    staleTime: Infinity,
    retry: 1,
  });
}

/**
 * The office action itself — what USPTO set out that it wanted.
 *
 * IT ONLY RUNS ONCE THERE IS A LETTER TO READ. `issuedOn` is the date of the
 * action the panel is already describing, taken from the history above it, so
 * this asks for that letter and no other — and while there is no action it is
 * simply not enabled, rather than making two requests to discover there was
 * nothing to fetch.
 *
 * `staleTime: Infinity` because a letter that has issued cannot change. It is
 * a document with a date on it, not a status.
 */
export function useOfficeAction(
  serial: string | undefined,
  issuedOn: string | undefined,
  enabled: boolean,
) {
  return useQuery<OfficeActionResult>({
    queryKey: ["office-action", serial ?? "", issuedOn ?? ""],
    queryFn: () => getOfficeAction({ data: { serial: serial ?? "", issuedOn: issuedOn ?? "" } }),
    enabled: enabled && !!serial?.trim() && !!issuedOn,
    staleTime: Infinity,
    retry: 1,
  });
}

/**
 * The office action restated in plain English.
 *
 * A MUTATION RATHER THAN A QUERY, and that is the whole shape of the feature.
 * Every other panel on a record surface reads a public register and costs
 * nothing, so it may run because a component mounted. This one spends a metered
 * call, so it runs when somebody presses the control and at no other moment —
 * the rule § Portfolio reading already sets for the one other reading in Bird,
 * and the same reason `useLogoBatch` is a mutation.
 *
 * `retry: false` for the metered-POST rule: a call that reached a vendor and
 * came back unusable has already been paid for, and asking again pays twice for
 * one answer.
 */
export function useOfficeActionReading() {
  return useMutation<ActionReadingOutcome, Error, { serial: string; issuedOn: string }>({
    mutationFn: (input) => getOfficeActionReading({ data: input }),
    retry: false,
  });
}

/**
 * What the Trademark Trial and Appeal Board was asked about this mark.
 *
 * `enabled` IS THE PANEL BEING ON SCREEN, which is not what it was. It was the
 * panel being OPEN, on the prosecution history's argument that a landscape of
 * thirty rows must not spend sixty requests on a question nobody asked. That
 * argument is about a LIST and was never true here: this panel renders on a
 * record SURFACE, of which at most one is ever mounted, so it is one read for
 * the record somebody deliberately opened — against a public docket that costs
 * no credential. Reading first is what lets the panel say "none on record"
 * instead of offering to open onto that sentence.
 *
 * `staleTime: Infinity` because a proceeding list is a docket's past. A new
 * filing is what changes it, which is what the watch bell on the same screen
 * is for.
 */
export function useProceedings(serial: string | undefined, enabled: boolean) {
  return useQuery<TtabResult>({
    queryKey: ["ttab", serial ?? ""],
    queryFn: () => getProceedings({ data: serial ?? "" }),
    enabled: enabled && !!serial?.trim(),
    staleTime: Infinity,
    retry: 1,
  });
}

/**
 * One patent record by its application number, seeded from the route loader.
 *
 * The mirror of `useMarkRecord`, for the same reason: `/patent/
 * $applicationNumber` loads the record during SSR so its link-preview card can
 * name the invention, and without seeding the page would fetch the same record
 * again the instant it hydrated.
 */
export function usePatentRecord(
  applicationNumber: string | undefined,
  enabled: boolean,
  initialData?: PatentRecordResult,
) {
  return useQuery<PatentRecordResult>({
    queryKey: ["patent-record", applicationNumber ?? ""],
    queryFn: () => getPatentRecord({ data: applicationNumber ?? "" }),
    enabled: enabled && !!applicationNumber?.trim(),
    staleTime: 10 * 60_000,
    retry: 1,
    ...(initialData ? { initialData } : {}),
  });
}

/**
 * A patent's first drawing sheet.
 *
 * TWO CONSUMERS, ONE CACHE, AND THE EDGE IS PART OF THE KEY. A row asks for a
 * thumbnail and the sheet above it asks for something worth looking at; both
 * are the same document read once per size. `staleTime: Infinity` because a
 * published drawing does not change — it is the picture USPTO printed.
 *
 * `retry: false` IS DELIBERATE AND IS NOT THE USUAL CAUTION. Retrieving one
 * drawing pulls the whole published document — measured at 965 KB for a
 * sixteen-page application, because the endpoint offers no way to ask for one
 * page. A retry is therefore another megabyte for a picture nobody asked twice
 * for, and the answer prop shows either way is the same silence.
 *
 * ENABLED IS WHAT BOUNDS A LIST. A hundred rows each pulling a megabyte is not
 * a feature, so a row passes `false` until it is actually on screen — see
 * `PatentDrawingThumb`. Nothing here fires on a search.
 */
export function usePatentDrawing(
  publicationNumber: string | undefined,
  maxEdge: number,
  enabled: boolean,
) {
  return useQuery<PatentDrawing | null>({
    queryKey: ["patent-drawing", publicationNumber ?? "", maxEdge],
    queryFn: () =>
      getPatentDrawing({ data: { publicationNumber: publicationNumber ?? "", maxEdge } }),
    enabled: enabled && !!publicationNumber?.trim(),
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * The register identifiers a pasted article cites.
 *
 * ON SUBMIT, NEVER WHILE TYPING, and `staleTime: Infinity` because the address
 * is the whole input — re-reading the same page bills a publisher's bandwidth
 * twice for one answer. `retry: false`: a page prop could not read once is one
 * it will not read by asking again, and each attempt is a fetch of somebody
 * else's site.
 */
export function useArticleIdentifiers(url: string, enabled: boolean) {
  return useQuery<ArticleIdentifiers | null>({
    queryKey: ["article-identifiers", url],
    queryFn: () => readArticleIdentifiers({ data: url }),
    enabled: enabled && url.trim().length > 0,
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * Which live sources are reachable.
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
    // A failed status check must not imply a source is available.
    placeholderData: UNCONFIGURED_STATUS,
  });
}

/** One-off profile fetch for imperative handlers (exports, refreshes). */
export const loadProfile = async (entityId: string): Promise<IpProfile | undefined> =>
  (await getLiveProfile({ data: entityId })) ?? undefined;

/**
 * Settings the operator controls, honoured by every page.
 *
 * Long `staleTime` because these change when one person flips a switch, not
 * with the data — and every screen mounts the shell that reads them, so a short
 * one would be a request per navigation for an answer that is almost never
 * different.
 *
 * It never fails: the handler falls back to the declared defaults, which are
 * the quiet ones. An outage cannot turn something on.
 */
export function useSiteSettings(): SiteSettings {
  const { data } = useQuery<SiteSettings>({
    queryKey: ["site-settings"],
    queryFn: () => getSiteSettings(),
    staleTime: 300_000,
    retry: false,
  });
  return data ?? DEFAULT_SETTINGS;
}
