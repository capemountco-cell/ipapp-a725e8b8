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
import type { ProsecutionResult } from "./tsdr-prosecution";
import type { OfficeActionResult } from "./office-action";
import type { ActionReadingOutcome } from "./office-action-reading";
import type { TtabResult } from "./ttab";
import { printNumber } from "./patent-drawing";
import type { Candidate, IpAsset, IpProfile, SourceRecord } from "@/domain/types";
import type { AdvancedFilters, DesignSearchResult, MarkSuggestion } from "./markbase";
import type { LogoReadingOutcome, VisualVerdictResult } from "./logo-vision";
import type { PortfolioDigest, ReadingOutcome } from "./portfolio-reading";
import type { MarkHolding, MarkQuestion } from "./mark-holders";
import type { EuLandscapeResult, LandscapeResult } from "../mark-landscape";
import type { ArticleSubjectOutcome } from "./article-subject";
import type { ArticleIdentifiers } from "../article-identifiers";

export type { ArticleIdentifiers };

/**
 * What each source can and cannot reach, stated wherever a screen would
 * otherwise show nothing. An empty result has to read as a coverage limit, not
 * as a finding about the register.
 */
export const SOURCE_NOTES = {
  /*
    THIS SAID "Each mark links to TSDR for verification", AND BOTH HALVES WERE
    WRONG. It pointed a reader off Bird — § Where a reader is never sent — and
    it had been false since the record sheet shipped, because a mark opens
    `/mark/{serial}` here. It also opened by naming which search USPTO does not
    publish, which is § What a reader is never told: a reader cannot act on it.
    What is left is the one thing they can.
  */
  trademarks:
    "This trademark count is a floor — what the search returned, not everything the register holds. Every mark opens its own record, with the serial USPTO filed it under.",
  trademarkIndexOpenTier:
    "That index is running without a key, which caps a page at 10 records and the month at 1,000 requests. A large portfolio is therefore retrieved in part: what is shown is a sample of the owner's marks, not the portfolio.",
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
  /** Whether that index is keyed. False means the reduced open tier. */
  trademarkIndexKeyed: boolean;
  /**
   * Whether the EU trade mark register can be reached.
   *
   * TRUE ONLY WHEN BOTH HALVES OF THE CREDENTIAL ARE SET, because EUIPO needs
   * both at once — a client id on one header and a bearer token minted from
   * the id AND the secret on another. Probed live, every header alone and no
   * header at all answer the identical `401 "Invalid client id or secret"`, so
   * the error cannot tell a deployment which half is missing. This can.
   */
  euTrademarks: boolean;
  /**
   * Whether an uploaded logo can be read at all.
   *
   * Surfaced so the upload panel can say the search is not configured rather
   * than accept an image and fail on it. Without this the allowance was claimed
   * BEFORE the read, so a visitor lost one of their checks to a call that could
   * never have run — and the failure read as "prop could not read this image",
   * which points at the picture rather than at the deployment.
   */
  logoVision: boolean;
  /** Whether federal court dockets (CourtListener) can be searched. */
  federalCourts: boolean;
  /*
    THERE IS NO `visionProviders` HERE, AND ITS ABSENCE IS THE ENFORCEMENT.

    This shape once carried the vendor labels so the consent step could name
    them. prop does not tell anybody which companies it is built on, and the
    reliable way to hold that is structural rather than editorial: if the
    labels never cross to the client, no screen can print one by accident and
    no later edit can reintroduce it without adding a field back.

    Same discipline as `credentials.server.ts`, which returns assembled headers
    and booleans and never a secret. `logoVision` above is the only thing a
    reader needs — whether an image can be read here at all.
  */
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
  trademarkIndexKeyed: false,
  euTrademarks: false,
  logoVision: false,
  federalCourts: false,
  notes: ["Source availability could not be checked."],
};

/** Which live sources are configured, as the UI needs to describe them. */
export interface SourceCapabilityFlags {
  usptoPatents: boolean;
  usptoTrademarkStatus: boolean;
  entityResolution: boolean;
  trademarkIndex: boolean;
  trademarkIndexKeyed: boolean;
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
      : "The USPTO patent register could not be reached, so no patent records were retrieved. A patent count of zero means not checked, not none — try again in a moment.",
  );
  notes.push(SOURCE_NOTES.trademarks);
  // Only when it applies. On a keyed plan this line would describe a limit the
  // deployment does not have, which is its own kind of misreport.
  if (!caps.trademarkIndexKeyed) notes.push(SOURCE_NOTES.trademarkIndexOpenTier);
  notes.push(SOURCE_NOTES.international);
  notes.push(SOURCE_NOTES.entities);

  return notes;
}

/** One patent row on a subject search. Flattened: the screen needs no asset. */
export interface PatentSubjectRow {
  applicationNumber: string;
  title: string;
  applicant: string;
  status: string;
  filingDate?: string | undefined;
  url: string;
  /**
   * The PUBLISHED document's number — a grant number where there is one, the
   * pre-grant publication otherwise. It travels on the row because the drawing
   * endpoint is keyed by it and by nothing else: without it a thumbnail would
   * have to fetch the whole record first, which is a second round trip per row
   * to learn a field the search already returned.
   *
   * Absent means the application has not published, and an unpublished
   * application has no drawing to show. That is the register, not a gap.
   */
  publicationNumber?: string | undefined;
}

export interface PatentSubjectResult {
  term: string;
  records: PatentSubjectRow[];
  /** The register's own count, which may exceed what was retrieved. */
  totalAvailable: number;
  truncated: boolean;
}

/** One row of a brand's patent holding. Flattened, like a subject row. */
export interface BrandPatentRow extends PatentSubjectRow {
  /** Which kind the identifiers settled, when they could. */
  kind?: "design" | "plant" | "utility" | undefined;
}

export interface BrandPatentResult {
  /** The live entity the owner resolved to — a real profile to open. */
  entityId: string;
  ownerName: string;
  records: BrandPatentRow[];
  /**
   * Applications retrieved before the kind filter, and the register's own total.
   *
   * BOTH TRAVEL, because the filter narrows a PAGE rather than the register.
   * "3 design patents" and "3 among the 100 prop retrieved of 20,431" are
   * different claims and only the second is one prop can make.
   */
  retrieved: number;
  totalAvailable: number;
  kind?: "design" | "plant" | "utility" | undefined;
  /** Retrieved records whose kind the identifiers could not settle. */
  unknownKind: number;
  truncated: boolean;
}

/**
 * The patents held by the company the register records as owning a brand.
 *
 * THE OWNER IS DECIDED ON THE CLIENT, FROM THE LANDSCAPE ALREADY ON SCREEN.
 * `readBrandOwner` is pure and the landscape is already in the query cache, so
 * resolving here would re-run a paged index walk to reach a figure the reader
 * can already see. It also keeps the sentence above the panel honest: every
 * number in it is one printed a few hundred pixels below.
 *
 * NULL IS "PROP COULD NOT LOOK", never "this company holds no patents".
 */
export const searchBrandPatents = createServerFn({ method: "GET" })
  .inputValidator((input: { owner: string; kind?: "design" | "plant" | "utility" }) => input)
  .handler(async ({ data }): Promise<BrandPatentResult | null> => {
    const owner = data.owner.trim();
    if (!owner) return null;

    try {
      const { searchBrandPatents: run } = await import("./uspto-patents.server");
      const found = await run(owner, new Date().toISOString(), {
        ...(data.kind ? { kind: data.kind } : {}),
      });
      if (!found) return null;

      const { patentKindOf } = await import("./uspto-patents");

      return {
        entityId: found.entityId,
        ownerName: found.ownerName,
        records: found.records.map((record) => ({
          applicationNumber: record.applicationNumber ?? "",
          title: record.title,
          applicant: record.nativeOwnerName,
          status: record.nativeStatus,
          filingDate: record.filingDate,
          url: record.url,
          publicationNumber: record.publicationNumber,
          kind: patentKindOf(record),
        })),
        retrieved: found.retrieved,
        totalAvailable: found.totalAvailable,
        ...(found.kind ? { kind: found.kind } : {}),
        unknownKind: found.unknownKind,
        truncated: found.truncated,
      };
    } catch (error) {
      console.error("brand patent search failed", error);
      return null;
    }
  });

export const getSourceStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<SourceStatus> => {
    const { capabilities } = await import("./credentials.server");
    const caps = capabilities();

    return {
      usptoPatents: caps.usptoPatents,
      usptoTrademarkStatus: caps.usptoTrademarkStatus,
      entityResolution: caps.entityResolution,
      trademarkIndex: caps.trademarkIndex,
      trademarkIndexKeyed: caps.trademarkIndexKeyed,
      /*
        REPORTED BECAUSE THERE WAS NO OTHER WAY TO KNOW. The EU adapter was
        written, mapped and tested and then had no caller and no status line,
        so a deployment that set both halves of the credential got no signal
        at all that it had worked — and one that set only half got the same
        silence. It is a BOOLEAN, like every other entry here: whether the
        deployment can reach the register, never the credential itself.
      */
      euTrademarks: caps.euTrademarks,
      logoVision: caps.logoVision,
      federalCourts: caps.federalCourts,
      notes: sourceNotes(caps),
    };
  },
);

/**
 * The public Supabase pair, for a deployment whose env is runtime-only.
 *
 * The browser prefers the build-time values Vite inlines and falls back to this
 * — see `client.ts`. Returns null rather than throwing when nothing is
 * configured, because a deployment without a database is a supported state:
 * search, research and profiles are unaffected.
 *
 * Both values are public by design. See `supabasePublicConfig` for why this one
 * exception to "never send a credential to the browser" is not one.
 */
export const getSupabasePublicConfig = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ url: string; publishableKey: string } | null> => {
    try {
      const { supabasePublicConfig } = await import("./credentials.server");
      return supabasePublicConfig() ?? null;
    } catch (error) {
      console.error("supabase config lookup failed", error);
      return null;
    }
  },
);

/**
 * Live candidates from the US registers.
 *
 * NOT gated on the patent key. Entity resolution spans both registers and the
 * trademark index answers without a credential, so a deployment with no patent
 * key can still resolve a company — through the marks it owns. Requiring
 * patents here returned an empty candidate list on every search, which reads as
 * "no such company" when the truth is that half the resolution was switched
 * off. `resolveLiveCandidates` already degrades per register.
 *
 * Returns an empty list rather than throwing when a source is unreachable.
 * There is nothing to fall back to, so the caller renders the "nothing matched"
 * panel, which states that only US registers were searched rather than
 * implying the entity holds no IP.
 */
export const searchLiveCandidates = createServerFn({ method: "GET" })
  .inputValidator((query: string) => query)
  .handler(async ({ data: query }): Promise<Candidate[]> => {
    const { hasAnyLiveSource } = await import("./credentials.server");
    if (!hasAnyLiveSource()) return [];

    try {
      const { resolveLiveCandidates } = await import("./live-source.server");
      return await resolveLiveCandidates(query);
    } catch (error) {
      console.error("live candidate search failed", error);
      return [];
    }
  });

/**
 * Every mark reading a term, with its status — the answer to "is this name
 * taken?" as register data rather than as a list of companies.
 *
 * Typing a brand used to resolve it as a COMPANY, which for "Pixate" produced
 * eighteen owners including Pirate Mike's and Captain Sundae, each captioned
 * "appears on US register records matching Pixate". They own PIRATE'S BOOTY.
 * The index's search is fuzzy and prop was reporting its tail as matches; see
 * `mark-landscape.ts` for the rule that fixed the sentence, and
 * `mark-landscape.server.ts` for why the walk stops on relevance.
 */
/**
 * Every EU mark reading a term.
 *
 * `null` is NOT-CHECKED and covers both the deployment with no EUIPO
 * credential and the request that did not complete. It is deliberately NOT an
 * empty landscape: a register Bird never asked, reported as "no EU mark has
 * this name", is § Live sources rule 6 broken on the screen where it would do
 * the most damage — somebody weighing a name across two jurisdictions.
 */
export const searchEuLandscape = createServerFn({ method: "GET" })
  .inputValidator((term: string) => term)
  .handler(async ({ data: term }): Promise<EuLandscapeResult | null> => {
    try {
      const { searchEuLandscape: search } = await import("./eu-landscape.server");
      return (await search(term)) ?? null;
    } catch (error) {
      console.error("EU landscape search failed", error);
      return null;
    }
  });

export const searchMarkLandscape = createServerFn({ method: "GET" })
  .inputValidator((term: string) => term)
  .handler(async ({ data: term }): Promise<LandscapeResult | null> => {
    try {
      const { searchMarkLandscape: search } = await import("./mark-landscape.server");
      return (await search(term)) ?? null;
    } catch (error) {
      // Null is "prop could not look", which the screen states as such. An
      // empty landscape would read as "nothing is registered", which is the
      // most misleading thing this particular screen could say.
      console.error("mark landscape search failed", error);
      return null;
    }
  });

/**
 * Patents whose title contains a phrase.
 *
 * NULL IS "PROP COULD NOT LOOK", never "there are no patents". A reader who
 * typed "… patents" asked this question specifically, so an empty answer from
 * an unconfigured or failing source reads as a finding rather than a gap —
 * § Live sources rule 6 at its most damaging. The screen states the two apart.
 */
export const searchPatentSubject = createServerFn({ method: "GET" })
  .inputValidator((term: string) => term)
  .handler(async ({ data: term }): Promise<PatentSubjectResult | null> => {
    const phrase = term.trim();
    if (phrase.length < 2) return null;

    try {
      const { searchPatentSubject: run } = await import("./uspto-patents.server");
      const found = await run(phrase, new Date().toISOString());
      if (!found) return null;

      return {
        term: phrase,
        records: found.records.map((record) => ({
          applicationNumber: record.applicationNumber ?? "",
          title: record.title,
          applicant: record.nativeOwnerName,
          status: record.nativeStatus,
          filingDate: record.filingDate,
          url: record.url,
          publicationNumber: record.publicationNumber,
        })),
        totalAvailable: found.totalAvailable,
        truncated: found.truncated,
      };
    } catch (error) {
      console.error("patent subject search failed", error);
      return null;
    }
  });

/**
 * A full profile for a live entity, or null when unavailable.
 *
 * Same reasoning as the candidate search: a trademark-only profile is a real
 * profile, and the patents it does not have are reported as `not-checked`
 * rather than as zero. Refusing to build one because a patent key is missing
 * discards the trademark records that were successfully retrieved.
 */
export const getLiveProfile = createServerFn({ method: "GET" })
  .inputValidator((entityId: string) => entityId)
  .handler(async ({ data: entityId }): Promise<IpProfile | null> => {
    const { hasAnyLiveSource } = await import("./credentials.server");
    if (!hasAnyLiveSource()) return null;

    const { buildLiveProfile } = await import("./live-source.server");
    return (await buildLiveProfile(entityId)) ?? null;
  });

/* ---------- advanced trademark search ---------- */

/**
 * Typeahead for the search box.
 *
 * Debounced by the caller, aborted on every keystroke that supersedes it. An
 * empty list on failure rather than an error: a suggestion list that cannot
 * load must never block the search the user is already typing.
 */
/**
 * Ranks the candidate names a pasted ARTICLE address offers.
 *
 * The one metered call the search box ever makes, and it is made on submit
 * rather than while typing — the reading under the box updates on every
 * keystroke and a network request cannot. The deterministic candidates are
 * already on screen by then; this only reorders them.
 *
 * Never returns nothing when there are candidates: a declining vendor must not
 * take prop's own reading of the address down with it, so the handler falls
 * back to the deterministic order and `degraded` says so.
 */
export const rankArticleSubject = createServerFn({ method: "POST" })
  .inputValidator((input: { url: string; candidates: string[]; repeated: string[] }) => input)
  .handler(async ({ data }): Promise<ArticleSubjectOutcome> => {
    try {
      const { rankArticleSubject: rank } = await import("./article-subject.server");
      return await rank(data.url, data.candidates, data.repeated);
    } catch (error) {
      console.error("article subject ranking failed", error);
      const { fallbackSubject } = await import("./article-subject");
      return {
        ranking: fallbackSubject(data.candidates, data.repeated),
        degraded: true,
        attempts: [],
      };
    }
  });

export const suggestMarkNames = createServerFn({ method: "GET" })
  .inputValidator((query: string) => query)
  .handler(async ({ data: query }): Promise<MarkSuggestion[]> => {
    try {
      const { suggestMarks } = await import("./markbase.server");
      return await suggestMarks(query);
    } catch (error) {
      console.error("mark suggest failed", error);
      return [];
    }
  });

/** One row of an advanced search: the query, what it matched, and the caveats. */
export interface AdvancedSearchRow {
  query: string;
  assets: IpAsset[];
  /** What the index reports for this query. Saturates — see `saturated`. */
  totalMatched: number;
  /** True when `totalMatched` is the index ceiling, so it means "at least". */
  saturated: boolean;
  /** Set when this one query failed while the others succeeded. */
  error?: string | undefined;
}

export interface AdvancedSearchOutcome {
  rows: AdvancedSearchRow[];
  /** Marks beyond the per-search ceiling, dropped and counted. */
  dropped: number;
  /** Serials the index holds no record for, in serial mode. */
  notFound: string[];
  /** Serials not looked up at all, because the fallback path caps lower. */
  notChecked: string[];
  /** True when a serial lookup used the index's real batch endpoint. */
  batched: boolean;
}

export interface AdvancedSearchInput {
  /** Raw text from the box. Commas separate marks or serial numbers. */
  query: string;
  mode: "marks" | "serials";
  filters: AdvancedFilters;
  perMark: number;
}

const EMPTY_OUTCOME: AdvancedSearchOutcome = {
  rows: [],
  dropped: 0,
  notFound: [],
  notChecked: [],
  batched: false,
};

/**
 * Several marks, or several serial numbers, in one submission.
 *
 * The two modes are genuinely different operations and are not interchangeable.
 * Mark mode is one `/search` per mark, because searching by mark TEXT has no
 * batch form at any plan. Serial mode uses the index's real batch endpoint
 * where the plan allows it and degrades to individual lookups where it does
 * not — reporting which path ran, and what it could not reach.
 */
export const runAdvancedSearch = createServerFn({ method: "POST" })
  .inputValidator((input: AdvancedSearchInput) => input)
  .handler(async ({ data: input }): Promise<AdvancedSearchOutcome> => {
    const retrievedAt = new Date().toISOString();

    try {
      const { parseMarkList, parseSerialList } = await import("./markbase");
      const { lookupSerials, searchMarks } = await import("./markbase.server");
      const { canonicalize } = await import("../canonicalize");
      const assetsOf = (records: Parameters<typeof canonicalize>[0]["sourceRecords"]) =>
        canonicalize({ sourceRecords: records, owners: [], assignments: [] }).assets;

      if (input.mode === "serials") {
        const { marks: serials, dropped } = parseSerialList(input.query);
        if (serials.length === 0) return { ...EMPTY_OUTCOME, dropped };

        const result = await lookupSerials(serials, retrievedAt);
        return {
          // One row per serial, so a result stays tied to the number that asked
          // for it — a flat list of marks cannot be reconciled against a
          // fifty-line input.
          rows: serials
            .filter((serial) => !result.notChecked.includes(serial))
            .map((serial) => {
              const records = result.records.filter((r) => r.applicationNumber === serial);
              return {
                query: serial,
                assets: assetsOf(records),
                totalMatched: records.length,
                saturated: false,
              };
            }),
          dropped,
          notFound: result.notFound,
          notChecked: result.notChecked,
          batched: result.batched,
        };
      }

      const { marks, dropped } = parseMarkList(input.query);
      if (marks.length === 0) return { ...EMPTY_OUTCOME, dropped };

      const results = await searchMarks(marks, input.filters, retrievedAt, {
        limit: input.perMark,
      });

      return {
        rows: results.map((result) => ({
          query: result.query,
          assets: assetsOf(result.records),
          totalMatched: result.totalMatched,
          saturated: result.saturated,
          error: result.error,
        })),
        dropped,
        notFound: [],
        notChecked: [],
        batched: false,
      };
    } catch (error) {
      console.error("advanced search failed", error);
      return EMPTY_OUTCOME;
    }
  });

/**
 * ONE trademark record, by serial number — what the record sheet renders.
 *
 * WHY THIS EXISTS AT ALL, because the obvious answer was tried and is wrong.
 * `/asset/{id}` resolves a record out of its OWNER's profile: no register
 * offers "fetch one record by prop's canonical id", so that route needs a
 * `?from=` entity to resolve against. A landscape's marks are canonicalized
 * under the synthetic entity `tm-landscape`, which has no profile — so every
 * mark in every landscape used to land on "Record not found", and the fix at
 * the time was to send the row to TSDR instead.
 *
 * A serial is the handle the index actually keys on, which is what makes this
 * possible where the route was not: nothing here needs an owner, a portfolio
 * or a canonical id. The record is retrieved by the same number the row
 * already carries.
 *
 * The asset comes back through `canonicalize` rather than as a raw
 * `SourceRecord`, so the sheet renders the same `IpAsset` shape the record
 * page does and the two cannot drift about what a field means. `owners` and
 * `assignments` are empty for the same reason they are in the advanced search:
 * the index publishes an owner STRING on the record, and inventing an `Owner`
 * to hang it on would assert a resolution prop has not made.
 *
 * THE OUTCOME IS CARRIED THROUGH, NEVER FLATTENED TO A NULLABLE ASSET. Four
 * states reach the screen as four sentences — see `lookupSerial`. A failed
 * retrieval presented as "no such record" would tell a reader that a mark
 * listed on the screen behind the sheet does not exist.
 */
export interface MarkRecordResult {
  outcome: "found" | "absent" | "unpresentable" | "unavailable";
  serial: string;
  asset?: IpAsset | undefined;
  /**
   * The owner AS THE REGISTER SPELLS IT, carried beside the asset.
   *
   * `canonicalize` is called here with no owner table — a serial lookup has no
   * portfolio to resolve against — so `recordedOwnerId` never lands and the
   * page had no owner on it at all. The source record's own
   * `nativeOwnerName` is the honest value: source-native, not normalized, and
   * exactly what invariant 6 says to preserve.
   */
  owner?: string | undefined;
  /**
   * True when this came from Bird's stored copy rather than a request made
   * now. The page then prints `retrievedAt`, because a copy is a claim about
   * the day it was taken (§ Live sources rule 4).
   */
  fromCopy?: true | undefined;
  /** When the index was asked. Absent when it was never reached. */
  retrievedAt?: string | undefined;
}

/**
 * A mark's prosecution history, on the tap that opens the panel.
 *
 * FETCHED ON OPEN, NEVER ON THE ROW. A landscape of thirty marks would
 * otherwise make thirty requests to answer a question nobody asked — the bound
 * `PatentDrawingThumb` already documents for the drawings, and
 * `CollapsiblePanel.onOpenChange` exists for exactly this.
 */
export const getProsecution = createServerFn({ method: "GET" })
  .inputValidator((serial: string) => serial)
  .handler(async ({ data }): Promise<ProsecutionResult> => {
    const { fetchProsecution } = await import("./tsdr-prosecution.server");
    return fetchProsecution(data);
  });

/**
 * The office action itself, for the one action the panel is describing.
 *
 * TWO ARGUMENTS, AND THE DATE IS NOT OPTIONAL. A file can hold several office
 * actions and the card is about one of them; asking for "the latest" would
 * quietly print the wrong letter under the right heading. The caller passes
 * the date it already has from the prosecution history on screen.
 *
 * IT RIDES ON THE SAME TAP as `getProsecution`, and it costs two more requests
 * — the file manifest, then the document. That is affordable because a record
 * surface mounts at most one of these and only asks once the history it has
 * already read names a letter to go and look at; it would not be affordable on
 * a landscape row, which is why nothing there calls it.
 */
export const getOfficeAction = createServerFn({ method: "GET" })
  .inputValidator((input: { serial: string; issuedOn: string }) => input)
  .handler(async ({ data }): Promise<OfficeActionResult> => {
    const { fetchOfficeAction } = await import("./office-action.server");
    return fetchOfficeAction(data.serial, data.issuedOn);
  });

/**
 * The office action restated in plain English, when a reader asks for it.
 *
 * A POST BECAUSE IT SPENDS SOMETHING. Every other server function on a record
 * surface reads a public register and costs nothing, so a GET that a browser or
 * a prefetch could fire again is harmless. This one makes a metered call, which
 * is the same reason `readLogo` is a mutation and the reason
 * `check-deployment.ts` is forbidden from touching either.
 *
 * The letter's own paragraphs never leave the server — see `fetchActionText`.
 * What comes back is the restatement, its citations already checked against the
 * rules the letter itself named.
 */
export const getOfficeActionReading = createServerFn({ method: "POST" })
  .inputValidator((input: { serial: string; issuedOn: string }) => input)
  .handler(async ({ data }): Promise<ActionReadingOutcome> => {
    const { readOfficeAction } = await import("./office-action-reading.server");
    return readOfficeAction(data.serial, data.issuedOn);
  });

/**
 * A mark's Board proceedings, on the tap that opens the panel.
 *
 * Same bound as `getProsecution` above and for the same reason — and here it
 * buys more, because a contested record costs TWO requests (the second reads
 * which proceedings the Board still has open). Thirty landscape rows would
 * otherwise be sixty.
 */
export const getProceedings = createServerFn({ method: "GET" })
  .inputValidator((serial: string) => serial)
  .handler(async ({ data }): Promise<TtabResult> => {
    const { fetchProceedings } = await import("./ttab.server");
    return fetchProceedings(data);
  });

/**
 * One mark by serial, LIVE: the record sheet and every client fetch. A found
 * answer refreshes Bird's stored copy, so a reader's own lookup also keeps the
 * crawler's page current.
 */
export const getMarkRecord = createServerFn({ method: "GET" })
  .inputValidator((serial: string) => serial)
  .handler(async ({ data: serial }): Promise<MarkRecordResult> => resolveMark(serial, false));

/**
 * One mark by serial for the PAGE at `/mark/{serial}` — the one a crawler opens.
 *
 * A COPY UNDER A WEEK OLD IS SERVED WITHOUT ASKING THE INDEX. The index is
 * metered and the host keeps no rendered page at the edge, so a crawl walking a
 * portfolio would otherwise spend the month's requests in days. The page prints
 * the retrieval date whenever it serves a copy (§ Live sources rule 4), and a
 * copy of ANY age stands in when the index cannot be reached — dated, which is
 * a better answer than "could not be retrieved" about a record Bird holds.
 */
export const getMarkRecordPage = createServerFn({ method: "GET" })
  .inputValidator((serial: string) => serial)
  .handler(async ({ data: serial }): Promise<MarkRecordResult> => resolveMark(serial, true));

async function resolveMark(serial: string, preferCopy: boolean): Promise<MarkRecordResult> {
  const id = serial.trim();
  if (!id) return { outcome: "absent", serial: id };

  const { readStoredMark, storeMark, isFresh } = await import("./mark-store.server");
  const stored = preferCopy ? await readStoredMark(id) : undefined;
  if (stored && isFresh(stored, Date.now()))
    return present(id, stored.record, stored.retrievedAt, true);

  const retrievedAt = new Date().toISOString();
  try {
    const { lookupSerial } = await import("./markbase.server");
    const found = await lookupSerial(id, retrievedAt);
    if (found.outcome === "found") {
      await storeMark(id, { record: found.record, retrievedAt });
      return present(id, found.record, retrievedAt, false);
    }
    if (found.outcome === "unavailable" && stored) {
      return present(id, stored.record, stored.retrievedAt, true);
    }
    return { outcome: found.outcome, serial: id };
  } catch (error) {
    console.error("mark record lookup failed", error);
    if (stored) return present(id, stored.record, stored.retrievedAt, true);
    // A throw is the request not completing. It is never an empty register.
    return { outcome: "unavailable", serial: id };
  }
}

async function present(
  id: string,
  record: SourceRecord,
  retrievedAt: string,
  fromCopy: boolean,
): Promise<MarkRecordResult> {
  const { canonicalize } = await import("../canonicalize");
  const { assets } = canonicalize({ sourceRecords: [record], owners: [], assignments: [] });
  const asset = assets[0];
  return asset
    ? {
        outcome: "found",
        serial: id,
        asset,
        owner: record.nativeOwnerName || undefined,
        retrievedAt,
        ...(fromCopy ? { fromCopy: true } : {}),
      }
    : { outcome: "unpresentable", serial: id };
}

/**
 * One patent record, resolved from its application number alone.
 *
 * WHY THIS EXISTS AT ALL: A PATENT HAD NO SHAREABLE PAGE. `/asset/{id}`
 * resolves a record out of its owner's PROFILE — no register offers "fetch one
 * record by prop's canonical id" — so a shared patent link had to carry a
 * `?from=`, and the route has no loader, so its preview card said "Record
 * detail — prop" about every patent anybody ever sent. A mark had `/mark/
 * $serial` for exactly this reason; the application number is the patent's
 * equivalent handle, and the register is keyed by it.
 *
 * FOUR OUTCOMES, LIKE THE MARK LOOKUP. `not-configured` is the one this page
 * needs most: with no key the register was never asked, and a page telling a
 * recipient "no such application" about a search that never ran is the failure
 * § Live sources rule 6 exists to prevent.
 */
export interface PatentRecordResult {
  outcome: "found" | "absent" | "unavailable" | "not-configured";
  applicationNumber: string;
  asset?: IpAsset | undefined;
  /**
   * The applicant AS THE REGISTER SPELLS IT, carried beside the asset for the
   * same reason `MarkRecordResult.owner` is: `canonicalize` runs here with no
   * owner table, so `recordedOwnerId` never lands.
   */
  owner?: string | undefined;
  /** The live entity the applicant resolves to, when one could be derived. */
  entityId?: string | undefined;
  retrievedAt?: string | undefined;
}

export const getPatentRecord = createServerFn({ method: "GET" })
  .inputValidator((applicationNumber: string) => applicationNumber)
  .handler(async ({ data: applicationNumber }): Promise<PatentRecordResult> => {
    /*
      THE SERIES PREFIX SURVIVES, and stripping it was a silent wrong answer.
      This dropped every non-digit before the lookup, so `RE47,533` — the way a
      patent is cited in every news story and filing — arrived as `47533`, which
      is not an application number and not a grant number, and the page reported
      "the register holds no application under this number" about a patent with
      a 22-page published document. `printNumber` keeps `RE`, `D` and `PP`; a
      plain application number still reduces to its digits.
    */
    const grant = printNumber(applicationNumber);
    const id = grant ?? applicationNumber.replace(/[^0-9]/g, "");
    if (!id) return { outcome: "absent", applicationNumber: applicationNumber.trim() };

    const retrievedAt = new Date().toISOString();
    try {
      const { lookupPatentApplication } = await import("./uspto-patents.server");
      const { canonicalize } = await import("../canonicalize");

      const found = await lookupPatentApplication(id, retrievedAt);
      if (found.outcome !== "found") return { outcome: found.outcome, applicationNumber: id };

      const { assets } = canonicalize({
        sourceRecords: [found.record],
        owners: [],
        assignments: [],
      });
      const asset = assets[0];
      return asset
        ? {
            outcome: "found",
            applicationNumber: id,
            asset,
            owner: found.record.nativeOwnerName || undefined,
            entityId: found.record.entityId,
            retrievedAt,
          }
        : { outcome: "absent", applicationNumber: id };
    } catch (error) {
      console.error("patent record lookup failed", error);
      // A throw is the request not completing. It is never an empty register.
      return { outcome: "unavailable", applicationNumber: id };
    }
  });

/**
 * A patent's first drawing sheet, as a picture.
 *
 * NO CREDENTIAL IS INVOLVED, WHICH IS WHY THIS CAN BE OFFERED AT ALL. The
 * document endpoint is public — the same standing TSDR's mark drawings have,
 * which prop already shows — so the drawing appears even where the record
 * beside it could not be reached. The two are separate answers to separate
 * requests and the screen never implies one from the other.
 *
 * `null` IS SILENT, DELIBERATELY, and it is the one place in prop where a
 * source that could not be reached prints nothing at all. Every other
 * not-checked answer stands where a NUMBER would go, and § Live sources rule 6
 * is about refusing to show a gap as a zero. A drawing is not a figure: an
 * application that never published has no sheet, most rows in a hundred-row
 * list have nothing worth a caption, and "the drawing could not be retrieved"
 * repeated down a list is noise about prop's plumbing rather than a fact about
 * the register — see § What a reader is never told. The record's own coverage
 * lines still say what was and was not retrieved.
 *
 * A DATA URL RATHER THAN BYTES, because the wire format server functions use
 * encodes a `Uint8Array` element by element. Base64 costs a third more bytes
 * and is what an `<img>` takes without a blob URL to create and revoke.
 */
export interface PatentDrawing {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * `maxEdge` is the caller's, and it is CLAMPED here rather than trusted.
 * Every caller is anonymous; an unbounded edge would decode one sheet into an
 * arbitrarily large PNG on request.
 */
const DRAWING_EDGE = { min: 64, max: 1200 } as const;

export const getPatentDrawing = createServerFn({ method: "GET" })
  .inputValidator((input: { publicationNumber: string; maxEdge: number }) => input)
  .handler(async ({ data }): Promise<PatentDrawing | null> => {
    const maxEdge = Math.min(
      DRAWING_EDGE.max,
      Math.max(DRAWING_EDGE.min, Math.round(data.maxEdge) || DRAWING_EDGE.min),
    );

    try {
      const { drawingPng } = await import("./patent-drawing.server");
      const drawn = await drawingPng(data.publicationNumber, maxEdge);
      if (!drawn) return null;

      // `btoa` over a binary string: the runtime has no Buffer, and the PNG is
      // a few kilobytes, so the intermediate string costs nothing worth saving.
      let binary = "";
      for (const byte of drawn.png) binary += String.fromCharCode(byte);
      return {
        dataUrl: `data:image/png;base64,${btoa(binary)}`,
        width: drawn.width,
        height: drawn.height,
      };
    } catch (error) {
      console.error("patent drawing failed", error);
      return null;
    }
  });

/**
 * The register identifiers a pasted article cites, each confirmed.
 *
 * THE ONE THING PROP TAKES OUT OF SOMEBODY'S PROSE, and it takes only numbers
 * it can put to a register and have answered — see `article-identifiers.ts`.
 * No party, no claim, no summary: a name lifted out of an article is an
 * assertion prop cannot check, and a number is one it can.
 *
 * `null` is "prop could not read the page" — a paywall, a login redirect, a
 * publication that answers a robot with a stub. The screen states that as a
 * gap. It is never "this article cites no patents".
 */
export const readArticleIdentifiers = createServerFn({ method: "GET" })
  .inputValidator((url: string) => url)
  .handler(async ({ data: url }): Promise<ArticleIdentifiers | null> => {
    const address = url.trim();
    if (!address) return null;

    try {
      const { readArticleIdentifiers: run } = await import("./article-text.server");
      return (await run(address)) ?? null;
    } catch (error) {
      console.error("article identifier read failed", error);
      return null;
    }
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
      const { searchMarkText } = await import("./markbase.server");
      const { canonicalize } = await import("../canonicalize");

      const records = await searchMarkText(mark, new Date().toISOString());
      return canonicalize({ sourceRecords: records, owners: [], assignments: [] }).assets;
    } catch (error) {
      console.error("similar mark search failed", error);
      return [];
    }
  });

/* ---------- who holds a mark ---------- */

/**
 * Who the register records as holding each named brand.
 *
 * The other half of the image funnel. A logo goes to the design index; a
 * SCREENSHOT goes here, because the IP question in a screenshot is written in
 * it as text — "does Meta hold a mark reading POCKET?" — and answering it needs
 * the register by name rather than a design code.
 *
 * Returns an empty list rather than throwing: a failed lookup is reported per
 * brand so one bad search does not read as "no marks exist".
 */
export const findMarkHolders = createServerFn({ method: "POST" })
  .inputValidator((questions: MarkQuestion[]) => questions)
  .handler(async ({ data: questions }): Promise<MarkHolding[]> => {
    try {
      const { findMarkHolders: find } = await import("./mark-holders.server");
      return await find(questions);
    } catch (error) {
      console.error("mark holder lookup failed", error);
      return [];
    }
  });

/* ---------- portfolio reading ---------- */

/**
 * A model's reading of a portfolio, in words rather than a score.
 *
 * ON DEMAND ONLY, never with the profile. It spends a metered call, and it is
 * the one thing on a profile page a reader cannot recompute from the records —
 * so they ask for it rather than finding it already sitting among numbers they
 * can check by hand.
 *
 * The digest is built client-side from the profile already on screen and
 * carries no entity name. See `portfolio-reading.ts`: a model handed the name
 * describes the brand it remembers instead of the records it was given.
 */
export const readPortfolio = createServerFn({ method: "POST" })
  .inputValidator((digest: PortfolioDigest) => digest)
  .handler(async ({ data: digest }): Promise<ReadingOutcome> => {
    try {
      const { readPortfolioRecords } = await import("./portfolio-reading.server");
      return await readPortfolioRecords(digest);
    } catch (error) {
      console.error("portfolio reading failed", error);
      return { attempts: [] };
    }
  });

/* ---------- design-code similarity ---------- */

/**
 * Marks classified under the same USPTO design elements as one given mark.
 *
 * Fetched on demand rather than with the profile. It costs several requests
 * against a metered index to build a comparison pool, and most readers open a
 * record without ever asking what resembles it — so the panel asks for this
 * only when it is opened.
 *
 * A failure returns `undefined` and the panel says the comparison could not
 * run. It must never return an empty match list on error: that reads as
 * "nothing resembles this mark", which is a finding, and prop would not have
 * made it.
 */
export const findDesignMatches = createServerFn({ method: "GET" })
  .inputValidator((serial: string) => serial)
  .handler(async ({ data: serial }): Promise<DesignSearchResult | undefined> => {
    try {
      const { findSimilarByDesign } = await import("./markbase.server");
      return await findSimilarByDesign(serial);
    } catch (error) {
      console.error("design match search failed", error);
      return undefined;
    }
  });

/* ---------- uploaded logos ---------- */

/**
 * What prop read in an uploaded logo, and the codes USPTO assigns it.
 *
 * The FIRST of two server functions, and the split is deliberate. This one
 * spends a vision call to read the image; the caller then searches prop's
 * design index from the browser — a public read needing no credential — and
 * sends only the candidates worth looking at back to `compareLogo`. Doing the
 * whole funnel server-side would mean either duplicating the Supabase client
 * there or spending comparison calls before anyone had seen what was found.
 */
export const readLogo = createServerFn({ method: "POST" })
  .inputValidator((input: { data: string; mediaType: string }) => input)
  .handler(async ({ data: input }): Promise<LogoReadingOutcome> => {
    try {
      const { isAcceptedImageType, MAX_IMAGE_BYTES } = await import("./logo-vision");

      /*
       * Both of these refuse BEFORE anything is transmitted or billed, and both
       * used to return the same "could not read this image" as a vendor
       * failure. They are the reader's to fix and nobody could tell.
       */
      if (!isAcceptedImageType(input.mediaType)) {
        return { unreadable: "unsupported-type", attempts: [] };
      }

      // Base64 is about 4/3 the size of the bytes it encodes; checking the
      // decoded size is what the API's own limit is measured against.
      if ((input.data.length * 3) / 4 > MAX_IMAGE_BYTES) {
        return { unreadable: "too-large", attempts: [] };
      }

      const { readLogo: read } = await import("./logo-vision.server");
      const { classifyDesign } = await import("./design-classify.server");
      const { classifiedElements } = await import("./design-classify");
      const { resolveElements } = await import("./design-manual.server");
      const { weighCodes } = await import("./design-manual");
      const { expandShapeFamily } = await import("./design-codes");

      const { reading, attempts } = await read({
        data: input.data,
        mediaType: input.mediaType,
      });
      if (!reading) {
        // No vendor asked at all is a different deployment state from every
        // vendor refusing, and only one of them is the operator's to fix now.
        return attempts.length === 0
          ? { unreadable: "no-vendor", attempts }
          : { unreadable: "vendor-failed", attempts };
      }

      /*
       * CLASSIFY FIRST, LOOK WORDS UP ONLY IF THAT FAILED.
       *
       * The model choosing from USPTO's own captured manual is the step that
       * makes a logo search find anything: measured over eight real images, the
       * word-lookup path put the right owner in the pool twice and this puts it
       * there five times. `selectCodes` drops anything absent from the captured
       * taxonomy, so the model cannot introduce a code USPTO does not publish.
       *
       * The manual lookup stays as the fallback rather than being deleted. It
       * needs no vendor at all, so a deployment whose vision chain is down still
       * classifies — degraded, and honestly so, rather than silently returning a
       * mark with no design codes.
       */
      let elements: Awaited<ReturnType<typeof resolveElements>> = [];
      if (reading.isFigurative) {
        const classified = await classifyDesign({
          data: input.data,
          mediaType: input.mediaType,
        }).catch(() => ({ codes: [] }));

        elements =
          classified.codes.length > 0
            ? classifiedElements(classified.codes)
            : await resolveElements(reading.elements);
      }

      /*
       * The shape family is expanded HERE, so retrieval and comparison agree on
       * one set of codes. Widening only the query would retrieve 7-Eleven's
       * trapezoid and then score it as a bare category match, which is the same
       * mark ranked as if prop had never looked for it.
       */
      const weighted = expandShapeFamily(weighCodes(elements));
      return {
        reading,
        elements,
        codes: weighted.map(({ code }) => code),
        codeWeights: weighted.map(({ weight }) => weight),
      };
    } catch (error) {
      console.error("logo reading failed", error);
      return { unreadable: "error", attempts: [] };
    }
  });

/**
 * The eye test: the uploaded logo beside each candidate's registered drawing.
 *
 * This is what makes a result match what a person expects. Shared design codes
 * FIND candidates, but a code only says two marks were each catalogued under
 * "small mammals" — not that one looks like the other. Two pictures compared is
 * what separates a beaver resembling a beaver from a beaver filed near one.
 *
 * Capped by `LOGO_LIMITS.compared`, because each comparison is a metered
 * request carrying two images.
 */
export const compareLogo = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      image: { data: string; mediaType: string };
      candidates: Array<{ serialNumber: string; drawingUrl: string }>;
    }) => input,
  )
  .handler(async ({ data: input }): Promise<VisualVerdictResult[]> => {
    try {
      const { isAcceptedImageType } = await import("./logo-vision");
      if (!isAcceptedImageType(input.image.mediaType)) return [];

      const { compareToMark } = await import("./logo-vision.server");
      const { LOGO_LIMITS } = await import("./logo-search.server");

      const image = { data: input.image.data, mediaType: input.image.mediaType };
      const out: VisualVerdictResult[] = [];

      // Sequential: each call carries two images, and firing a dozen at once at
      // a metered endpoint is how a rate limit turns into a half-finished
      // result that looks complete.
      for (const candidate of input.candidates.slice(0, LOGO_LIMITS.compared)) {
        const verdict = await compareToMark(image, candidate.serialNumber, candidate.drawingUrl);
        if (verdict) out.push(verdict);
      }
      return out;
    } catch (error) {
      console.error("logo comparison failed", error);
      return [];
    }
  });
