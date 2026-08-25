/**
 * Pure mapping between the USPTO Open Data Portal patent schema and prop's
 * domain model. No I/O, no credentials — see `uspto-patents.server.ts` for the
 * requests that produce these payloads.
 *
 * Field names and shapes were captured from live responses on 2026-08-20:
 *   POST https://api.uspto.gov/api/v1/patent/applications/search
 *   GET  https://api.uspto.gov/api/v1/patent/applications/{id}/assignment
 *
 * The rule throughout: never invent a value the register did not supply. A
 * record missing something essential is dropped and counted, not padded with a
 * guess, because a fabricated identifier or date would flow straight into the
 * headline numbers.
 */
import type { AssetType, AssignmentEvent, Candidate, SourceRecord } from "@/domain/types";
import { normalizeOwnerName } from "../normalize";

/* ---------- the shapes USPTO actually returns ---------- */

export interface OdpApplicationMetaData {
  inventionTitle?: string;
  firstApplicantName?: string;
  applicationStatusDescriptionText?: string;
  applicationStatusDate?: string;
  filingDate?: string;
  effectiveFilingDate?: string;
  grantDate?: string;
  patentNumber?: string;
  earliestPublicationNumber?: string;
  cpcClassificationBag?: string[];
  applicantBag?: Array<{ applicantNameText?: string }>;
}

export interface OdpPatentWrapper {
  applicationNumberText?: string;
  applicationMetaData?: OdpApplicationMetaData;
}

export interface OdpSearchResponse {
  count?: number;
  patentFileWrapperDataBag?: OdpPatentWrapper[];
  facets?: Record<string, Array<{ value?: string; count?: number }>>;
}

export interface OdpAssignmentEntry {
  reelAndFrameNumber?: string;
  conveyanceText?: string;
  assignmentRecordedDate?: string;
  assignmentReceivedDate?: string;
  assignorBag?: Array<{ assignorName?: string; executionDate?: string }>;
  assigneeBag?: Array<{ assigneeNameText?: string }>;
}

export interface OdpAssignmentResponse {
  patentFileWrapperDataBag?: Array<{ assignmentBag?: OdpAssignmentEntry[] }>;
}

/**
 * Asset types this adapter does not search at all.
 *
 * USPTO publishes no API that lists a company's trademarks from an owner name,
 * so a live profile contains no trademark records — and a count of zero there
 * means NOT CHECKED, not none. Travels on the profile so the UI can render a
 * state instead of a misleading number.
 */
export const UNCHECKED_ASSET_TYPES: AssetType[] = ["trademark"];

/* ---------- entity ids ---------- */

/**
 * Live entities are namespaced so they can never collide with a seeded one, and
 * so a profile route can tell which adapter to ask. The suffix is the owner
 * normalization key, which is what collapses "Halcyon Tech, Inc." and
 * "HALCYON TECH, INC." into a single entity.
 */
export const LIVE_ENTITY_PREFIX = "usp:";

export const liveEntityId = (applicantName: string): string =>
  `${LIVE_ENTITY_PREFIX}${normalizeOwnerName(applicantName)}`;

export const isLiveEntityId = (entityId: string): boolean =>
  entityId.startsWith(LIVE_ENTITY_PREFIX);

export const applicantKeyFromEntityId = (entityId: string): string =>
  entityId.slice(LIVE_ENTITY_PREFIX.length);

/* ---------- source records ---------- */

const trimmed = (value: string | undefined): string | undefined => {
  const text = value?.trim();
  return text ? text : undefined;
};

export interface MappedRecords {
  records: SourceRecord[];
  /** Rows dropped for want of an identifier, applicant, title or filing date. */
  skipped: number;
}

/**
 * Maps ODP rows to source records.
 *
 * Skips rather than guesses when an essential field is absent. `applicationNumberText`
 * is the dedup identity, `filingDate` drives the filing-year metrics, and
 * `firstApplicantName` is what ownership is derived from — a record missing any
 * of them cannot be counted honestly.
 */
export function toSourceRecords(
  response: OdpSearchResponse,
  entityId: string,
  retrievedAt: string,
): MappedRecords {
  const records: SourceRecord[] = [];
  let skipped = 0;

  for (const wrapper of response.patentFileWrapperDataBag ?? []) {
    const meta = wrapper.applicationMetaData ?? {};
    const applicationNumber = trimmed(wrapper.applicationNumberText);
    const title = trimmed(meta.inventionTitle);
    const owner =
      trimmed(meta.firstApplicantName) ?? trimmed(meta.applicantBag?.[0]?.applicantNameText);
    const filingDate = trimmed(meta.filingDate);

    if (!applicationNumber || !title || !owner || !filingDate) {
      skipped += 1;
      continue;
    }

    const grantDate = trimmed(meta.grantDate);
    const patentNumber = trimmed(meta.patentNumber);
    const effectiveFilingDate = trimmed(meta.effectiveFilingDate);

    records.push({
      id: `uspto-odp-${applicationNumber}`,
      register: "uspto-patent-center",
      retrievedAt,
      // Deep link to the actual application, not a generic search page —
      // unlike the demo records, this one really is there.
      url: `https://patentcenter.uspto.gov/applications/${applicationNumber}`,
      assetType: "patent",
      nativeJurisdiction: "US",
      applicationNumber,
      // A granted patent's number is its authoritative identifier; before grant
      // the pre-grant publication is the best available one.
      publicationNumber: patentNumber ?? trimmed(meta.earliestPublicationNumber),
      title,
      nativeOwnerName: owner,
      nativeStatus: trimmed(meta.applicationStatusDescriptionText) ?? "",
      filingDate,
      registrationDate: grantDate,
      // Only a genuine earlier priority claim, not a restatement of the filing date.
      priorityDate:
        effectiveFilingDate && effectiveFilingDate < filingDate ? effectiveFilingDate : undefined,
      statusChangedOn: trimmed(meta.applicationStatusDate),
      cpcClasses: meta.cpcClassificationBag?.length ? meta.cpcClassificationBag : undefined,
      entityId,
      isDemo: false,
    });
  }

  return { records, skipped };
}

/* ---------- which kind of patent ---------- */

/**
 * Design, plant or utility — read off the identifiers prop already retrieves.
 *
 * NO NEW FIELD AND NO NEW REQUEST. USPTO assigns design applications the SERIES
 * CODE 29 and numbers granted design patents `D…`; plant patents are `PP…`.
 * Those are the first two characters of `applicationNumberText` and of the
 * grant number this adapter already stores, so "only the design patents" is a
 * question answerable from data in hand. The ODP schema may also carry an
 * application-type field; it is not in any response captured here, and building
 * on one that might not exist would put a filter behind a key nobody can test.
 *
 * `undefined` IS A REAL ANSWER and the reason this is not a boolean. An
 * application that has not granted carries no grant number, and its series
 * code says utility rather than proving it — series 29 is the only one of the
 * three that identifies itself. A filter built on this therefore KEEPS what it
 * can name and says how many it could not, rather than quietly reclassifying
 * the remainder as the kind nobody asked for.
 */
export type PatentKind = "design" | "plant" | "utility";

export function patentKindOf(record: {
  applicationNumber?: string | undefined;
  publicationNumber?: string | undefined;
}): PatentKind | undefined {
  const application = record.applicationNumber?.replace(/[^0-9A-Za-z]/g, "") ?? "";
  // `publicationNumber` carries the GRANT number when there is one — see
  // `toSourceRecords`, which prefers it over the pre-grant publication.
  const grant = record.publicationNumber?.replace(/[^0-9A-Za-z]/g, "").toUpperCase() ?? "";

  if (application.startsWith("29")) return "design";
  if (grant.startsWith("PP")) return "plant";
  // A single D, never `DE` or another two-letter prefix a foreign number uses.
  if (/^D\d/.test(grant)) return "design";
  /*
   * All-numeric means GRANTED or PUBLISHED, and a design is neither: it is not
   * published before grant, and a granted one is numbered `D…`. So this slot
   * carrying digits rules design out however it was filled — which is what
   * matters, since `toSourceRecords` collapses grant and pre-grant publication
   * into it and nothing downstream can tell them apart.
   */
  if (/^\d+$/.test(grant)) return "utility";
  return undefined;
}

/* ---------- assignments ---------- */

/**
 * Maps the assignment payload for ONE application.
 *
 * `reelAndFrameNumber` is the register's own stable key for a conveyance, so it
 * is used for the event id; without it the entry is dropped rather than given a
 * synthetic identity that could collide across applications.
 */
export function toAssignmentEvents(
  applicationNumber: string,
  response: OdpAssignmentResponse,
): AssignmentEvent[] {
  const events: AssignmentEvent[] = [];

  for (const wrapper of response.patentFileWrapperDataBag ?? []) {
    for (const entry of wrapper.assignmentBag ?? []) {
      const reelFrame = trimmed(entry.reelAndFrameNumber);
      const recordedAt =
        trimmed(entry.assignmentRecordedDate) ?? trimmed(entry.assignmentReceivedDate);
      const assignor = trimmed(entry.assignorBag?.[0]?.assignorName);
      const assignee = trimmed(entry.assigneeBag?.[0]?.assigneeNameText);
      if (!reelFrame || !recordedAt || !assignor || !assignee) continue;

      events.push({
        id: `uspto-asg-${reelFrame.replace(/[^0-9]/g, "-")}`,
        appliesToIdentifiers: [applicationNumber],
        assetIds: [],
        recordedAt,
        executedAt: trimmed(entry.assignorBag?.[0]?.executionDate),
        conveyance: trimmed(entry.conveyanceText) ?? "Conveyance recorded",
        assignorName: assignor,
        assigneeName: assignee,
        reelFrame,
        register: "uspto-assignments",
      });
    }
  }

  return events;
}

/* ---------- entity resolution from facets ---------- */

export interface ApplicantGroup {
  /** Owner normalization key — the identity that variants collapse onto. */
  key: string;
  /** The most common spelling, used for display. */
  displayName: string;
  /** Every spelling the register uses, so the variance is visible. */
  variants: string[];
  applications: number;
}

/**
 * Groups the raw applicant facet by owner normalization key.
 *
 * This is the live counterpart of prop's whole owner-normalization premise: the
 * register really does carry "Halcyon Tech, Inc." and "HALCYON TECH, INC." as
 * separate facet values for one company, and separate companies that merely
 * share a word stay separate.
 */
/**
 * Patents whose TITLE contains a phrase.
 *
 * WHY A TITLE SEARCH EXISTS AT ALL. prop only ever asked this endpoint one
 * question — who is the applicant — so "secure communication of network
 * traffic" could not be searched, and a query naming a subject came back as a
 * trademark landscape for a mark reading that whole sentence. The endpoint was
 * never the limit: `q` is a field-scoped query and `inventionTitle` is one of
 * the fields it indexes.
 *
 * AND ITS CEILING IS WORTH KNOWING BEFORE ANYONE RELIES ON IT. A US design
 * patent is titled by the ARTICLE, not the product — 37 CFR 1.153 requires it —
 * so Apple's iPod design patents are called "Electronic device" and contain the
 * word iPod nowhere. A title search for a PRODUCT NAME will find little, and
 * that is the register being consistent rather than prop failing. Subject
 * phrases are what this answers; product names are what the applicant route
 * answers, which is why prop runs both and says so.
 */
export const titleQuery = (term: string): string => `${TITLE_FIELD}:${asPhraseValue(term)}`;

/** The field, and the escaping, shared with the applicant search. */
export const TITLE_FIELD = "applicationMetaData.inventionTitle";

/**
 * Escapes a value for the ODP query syntax and wraps it as a phrase.
 *
 * A phrase, not loose words: "secure communication" as bare terms matches any
 * title carrying either, which is most of the register.
 */
export const asPhraseValue = (value: string): string => `"${value.replace(/["\\]/g, " ").trim()}"`;

export function groupApplicants(response: OdpSearchResponse): ApplicantGroup[] {
  const facet = response.facets?.["applicationMetaData.firstApplicantName"] ?? [];
  const groups = new Map<string, ApplicantGroup>();

  for (const entry of facet) {
    const name = trimmed(entry.value);
    const count = entry.count ?? 0;
    if (!name || count <= 0) continue;

    const key = normalizeOwnerName(name);
    if (!key) continue;

    const existing = groups.get(key);
    if (existing) {
      existing.variants.push(name);
      existing.applications += count;
      // Display the spelling the register uses most often.
      if (count > (facet.find((e) => e.value === existing.displayName)?.count ?? 0)) {
        existing.displayName = name;
      }
    } else {
      groups.set(key, { key, displayName: name, variants: [name], applications: count });
    }
  }

  return [...groups.values()].sort((a, b) => b.applications - a.applications);
}

/** Turns grouped applicants into the candidate cards the search screen renders. */
export function toCandidates(groups: ApplicantGroup[], query: string): Candidate[] {
  const normalizedQuery = normalizeOwnerName(query);

  return groups.map((group) => {
    const exact = group.key === normalizedQuery;
    const prefix = !exact && group.key.startsWith(normalizedQuery);

    return {
      entityId: `${LIVE_ENTITY_PREFIX}${group.key}`,
      title: group.displayName,
      entityTypeLabel: "Patent applicant",
      jurisdiction: "United States",
      aliases: group.variants.length > 1 ? group.variants : [],
      summary:
        group.variants.length > 1
          ? `Recorded on US patent applications under ${group.variants.length} spellings, collapsed onto one owner.`
          : "Recorded as applicant on US patent applications.",
      recordHint: `${group.applications} US patent application${group.applications === 1 ? "" : "s"}`,
      matchStrength: exact ? "high" : prefix ? "medium" : "low",
      matchReason: exact
        ? `Exact match on applicant name “${group.displayName}” in the USPTO register.`
        : `Applicant name “${group.displayName}” in the USPTO register matched “${query}”.`,
      kind: "legal-entity",
    } satisfies Candidate;
  });
}
