/**
 * prop — typed domain models.
 *
 * These models are transport-agnostic: the live USPTO adapters produce them
 * today, and another register's adapter can produce the same shapes without any
 * UI change.
 *
 * The central invariant: a SourceRecord is a raw row retrieved from ONE
 * register. An IpAsset is the CANONICAL right that one or more source records
 * describe. Every displayed number is counted over canonical assets; every
 * contributing source record is preserved as provenance.
 */

export type AssetType = "trademark" | "patent";

/** Normalized status, derived from the source-native status text. */
export type AssetStatus =
  | "registered"
  | "granted"
  | "pending"
  | "allowed"
  | "abandoned"
  | "expired"
  | "cancelled"
  | "unknown";

/**
 * `undetermined` is not a fourth kind of right — it means the register's status
 * could not be resolved to one of the other three.
 *
 * It exists because the alternative is worse. Trademark statuses arrive as
 * numeric codes from a set of 100+, so an unrecognised one is inevitable; and
 * folding those into `inactive` would report live, prosecutable applications as
 * dead rights. Counting them separately keeps the totals reconciling without
 * asserting something false about the mark.
 */
export type StatusBucket = "active" | "pending" | "inactive" | "undetermined";

export type Confidence = "high" | "medium" | "low";

export type RegisterId =
  | "uspto-tsdr"
  | "uspto-patent-center"
  | "uspto-assignments"
  | "wipo-brand-db"
  | "euipo-esearch"
  | "ipo-uk";

export interface Register {
  id: RegisterId;
  /** Register name as a person would cite it. */
  label: string;
  /** Search entry point for the register. */
  searchUrl: string;
  authority: string;
}

/* ---------- provenance ---------- */

/**
 * One raw row as retrieved from a single register.
 *
 * Several source records may describe the same canonical right — for example
 * a US mark appears in both USPTO TSDR and the WIPO Global Brand Database.
 * Canonicalization collapses them; nothing is discarded.
 */
export interface SourceRecord {
  id: string;
  register: RegisterId;
  retrievedAt: string;
  /** Deep link to the register's search entry point. */
  url: string;

  /* --- dedup key components --- */
  assetType: AssetType;
  /** Jurisdiction exactly as the source states it, before normalization. */
  nativeJurisdiction: string;
  applicationNumber?: string | undefined;
  registrationNumber?: string | undefined;
  publicationNumber?: string | undefined;

  /* --- payload, as stated by the source --- */
  title: string;
  /** Owner string exactly as the source states it, before normalization. */
  nativeOwnerName: string;
  /** Status text exactly as the source states it, before normalization. */
  nativeStatus: string;
  /**
   * The status CODE the source published, kept beside the wording it resolved
   * to. Invariant 6 in its ordinary form — a source-native value is preserved
   * alongside the normalized one — and the code is the more useful half of the
   * pair here, because register procedure is keyed on it. USPTO's `602` is
   * "abandoned because no response was filed to an office action within the
   * response period"; the label "Abandoned — Failure to Respond" is that
   * sentence's summary and cannot be matched back to the rule with confidence.
   */
  nativeStatusCode?: string | undefined;
  /**
   * Normalized status, when the source published a status CODE rather than free
   * text. Set it and downstream never re-parses `nativeStatus` — which matters
   * because USPTO's own trademark wording defeats keyword matching: "Renewed
   * Post Reg." and "Section 8 and 15 — Accepted and acknowledged" both describe
   * live registrations and contain no word that says so.
   */
  resolvedStatus?: AssetStatus | undefined;
  /** Absent when the source does not publish one. Never guessed. */
  filingDate?: string | undefined;
  registrationDate?: string | undefined;
  priorityDate?: string | undefined;
  /** When the source dates a status change (abandonment, cancellation, lapse). */
  statusChangedOn?: string | undefined;
  niceClasses?: string[] | undefined;
  cpcClasses?: string[] | undefined;
  goodsAndServices?: string | undefined;
  abstract?: string | undefined;
  familyId?: string | undefined;
  /** Foreign filing this record claims priority from, when stated. */
  foreignPriority?: ForeignPriority | undefined;
  /** Entity this record was retrieved under. */
  entityId: string;
  /**
   * False for anything retrieved from a register, which today is everything.
   *
   * Kept as the enforcement point rather than deleted: any future source that
   * is not a fresh retrieval — a cache, a fixture, an offline mode — must set
   * it, and without the field there would be nothing to stop such a record
   * being presented as freshly retrieved.
   */
  isDemo: boolean;
}

export interface ForeignPriority {
  jurisdiction: string;
  applicationNumber: string;
  filedOn: string;
}

/* ---------- ownership ---------- */

export interface Owner {
  id: string;
  name: string;
  /** Normalization key that every alias of this owner collapses to. */
  normalizedKey: string;
  legalForm?: string | undefined;
  jurisdictionOfFormation?: string | undefined;
  aliases: string[];
}

export interface AssignmentEvent {
  id: string;
  /**
   * Register identifiers the conveyance names, exactly as printed on the
   * assignment record. Canonicalization resolves these to canonical assets.
   */
  appliesToIdentifiers: string[];
  /** Canonical assets resolved from `appliesToIdentifiers`. */
  assetIds: string[];
  recordedAt: string;
  executedAt?: string | undefined;
  conveyance: string;
  assignorName: string;
  assigneeName: string;
  reelFrame?: string | undefined;
  sourceRecordId?: string | undefined;
  register: RegisterId;
}

export interface StatusEvent {
  id: string;
  at: string;
  /** Source-native status code. */
  code: string;
  description: string;
  /**
   * The status this event resolved to, when the source published a code rather
   * than only wording. Same reason as `SourceRecord.resolvedStatus`: USPTO's
   * trademark vocabulary defeats keyword matching, and "Notice of Allowance —
   * Cancelled" is a live application whose text contains a terminal word.
   * Reading the words would paint that event as the death of the right.
   */
  resolvedStatus?: AssetStatus | undefined;
}

export interface PatentFamily {
  id: string;
  label: string;
}

/* ---------- discrepancies ---------- */

export type DiscrepancyKind = "ownership" | "coverage" | "alias" | "status";

/**
 * A recorded inconsistency between sources. Descriptive only — prop states what
 * the records disagree about and never resolves it as a legal conclusion.
 */
export interface Discrepancy {
  id: string;
  kind: DiscrepancyKind;
  severity: "info" | "warning";
  summary: string;
  detail: string;
  assetIds: string[];
}

/* ---------- canonical assets ---------- */

/**
 * One canonical asset = one jurisdictional application or right.
 *
 * Related international counterparts and patent-family members are LINKED via
 * `relatedAssetIds` / `familyId`, never collapsed into one another, so headline
 * counts stay honest.
 */
export interface IpAsset {
  id: string;
  entityId: string;
  type: AssetType;
  title: string;

  /** Normalized status derived from `nativeStatuses`. */
  status: AssetStatus;
  statusBucket: StatusBucket;
  /**
   * Every source-native status string that contributed, for transparency —
   * with the code the register published it under, where it published one.
   */
  nativeStatuses: Array<{ register: RegisterId; value: string; code?: string | undefined }>;

  /** Normalized jurisdiction. */
  jurisdiction: string;
  /** Resolved recorded owner, or undefined when sources disagree irreconcilably. */
  recordedOwnerId: string | undefined;
  /** Every distinct normalized owner key the sources assert for this asset. */
  assertedOwnerIds: string[];
  originalOwnerId: string | undefined;

  applicationNumber?: string | undefined;
  registrationNumber?: string | undefined;
  publicationNumber?: string | undefined;
  /** The identifier used as the dedup key. */
  authoritativeIdentifier: string;

  /** Absent when no source published one. Excluded from the filing trend. */
  filingDate?: string | undefined;
  filingYear?: number | undefined;
  registrationDate?: string | undefined;
  priorityDate?: string | undefined;

  niceClasses?: string[] | undefined;
  cpcClasses?: string[] | undefined;
  goodsAndServices?: string | undefined;
  abstract?: string | undefined;
  familyId?: string | undefined;
  foreignPriority?: ForeignPriority | undefined;
  /** Counterparts in other jurisdictions / same family. Never merged. */
  relatedAssetIds: string[];

  confidence: Confidence;
  lastVerifiedAt: string;
  /** Every contributing source record, in retrieval order. */
  sourceRecordIds: string[];
  assignmentIds: string[];
  statusEvents: StatusEvent[];
  discrepancyIds: string[];
  /** True when sources assert more than one distinct current recorded owner. */
  hasOwnershipConflict: boolean;
  /** True only when EVERY contributing source record is demo data. */
  isDemo: boolean;
}

/* ---------- entities ---------- */

export interface EntityAlias {
  value: string;
  kind: "brand" | "legal" | "former" | "product" | "abbreviation";
}

export interface EntityRelationship {
  relatedEntityId?: string | undefined;
  relatedName: string;
  kind: "subsidiary" | "affiliate" | "parent" | "possible-match" | "successor";
  note: string;
  certainty: "asserted-by-record" | "inferred" | "unverified";
}

export interface Entity {
  id: string;
  displayName: string;
  canonicalName: string;
  entityType: "company" | "brand-ecosystem" | "product-line" | "person";
  legalForm?: string | undefined;
  jurisdictionOfFormation?: string | undefined;
  aliases: EntityAlias[];
  relationships: EntityRelationship[];
  /** Short identifying context shown on the candidate card. */
  summary: string;
  ownerIds: string[];
  /** Member entity ids when this is a combined ecosystem view. */
  memberEntityIds: string[];
}

export interface Candidate {
  entityId: string;
  title: string;
  entityTypeLabel: string;
  jurisdiction: string;
  aliases: string[];
  summary: string;
  recordHint: string;
  matchStrength: Confidence;
  /** Why this candidate matched — shown verbatim on the card. */
  matchReason: string;
  kind: "legal-entity" | "ecosystem";
}

/* ---------- research jobs ---------- */

export type JobStepId =
  | "resolve-owner"
  | "uspto-trademarks"
  | "uspto-patents"
  | "assignments"
  | "international"
  | "normalize"
  | "reconcile"
  | "quantify";

/**
 * `not-checked` is distinct from `failed` and from a zero result: it means no
 * search of that kind was performed at all, so the absence of records says
 * nothing about the register. Presenting an unchecked source as "0 found" would
 * be the single most misleading thing this product could do.
 */
export type JobStepState = "queued" | "running" | "complete" | "partial" | "failed" | "not-checked";

export interface ResearchStep {
  id: JobStepId;
  label: string;
  detail: string;
  state: JobStepState;
  startedAt?: string | undefined;
  finishedAt?: string | undefined;
  /** Real counts produced by the demo adapter for this step. */
  resultSummary?: string | undefined;
  retryable?: boolean | undefined;
}

export type JobState = "running" | "done" | "needs-attention";

/**
 * A multi-term name check somebody started.
 *
 * WHY THIS IS NOT A `ResearchJob`. A job researches ONE entity through a
 * pipeline of register steps and settles when its profile page is opened. A
 * name check has no entity, no steps and no profile — it is a list of names
 * measured against the register, and its unit of progress is a NAME rather
 * than a source.
 *
 * WHY IT IS NOT JUST A `RecentSearch`. It is, additionally, a to-do list.
 * Somebody who types eight brand names is checking eight things and will not
 * finish in one sitting; the recent-searches row it used to leave behind was a
 * bare comma-joined string with no label, no count and nothing saying it stood
 * for eight separate answers.
 *
 * IT CLOSES WHEN IT IS DISMISSED, and deliberately not on a timer or on
 * arrival. A research job can settle by itself because prop knows when the
 * research finished; only the person checking the names knows when they are
 * done with them.
 */
export interface OpenSearch {
  id: string;
  /** What was TYPED, so resuming re-runs the search that was actually made. */
  raw: string;
  terms: string[];
  createdAt: string;
}

export interface ResearchJob {
  id: string;
  query: string;
  /**
   * WHO WAS REACHED, where `query` is what was TYPED. Optional because jobs
   * stored before this field existed have none, and a reader's history is not
   * worth discarding to add a label.
   *
   * The distinction is the same one `RecentSearch` draws and for the same
   * reason: typing "Pixate" reaches one of about twenty companies whose records
   * match that string, so a list labelled by the query alone shows the same
   * word twice and opens two unrelated businesses.
   */
  displayName?: string | undefined;
  entityId: string;
  scope: "legal-entity" | "ecosystem";
  createdAt: string;
  startedAt: number;
  retriedInternationalAt?: number | undefined;
  skippedInternational?: boolean | undefined;
  steps: ResearchStep[];
  state: JobState;
}

/* ---------- quantification ---------- */

export interface Metrics {
  identifiableAssets: number;
  trademarks: number;
  patents: number;
  active: number;
  pending: number;
  inactive: number;
  /**
   * Assets whose register status could not be resolved. Counted separately so
   * `active + pending + inactive + undetermined === identifiableAssets` still
   * holds without any of them being asserted as dead.
   */
  undetermined: number;
  /** Assets with no published filing date — omitted from the filing trend. */
  undatedAssets: number;
  jurisdictions: number;
  recordedOwnerEntities: number;
  assignmentEvents: number;
  /** % of canonical assets with one resolved owner and no ownership conflict. */
  ownershipClarityPct: number;
  /** % of canonical assets carrying a registration/publication identifier. */
  dataCompletenessPct: number;
  highConfidence: number;
  /** Raw source rows retrieved before deduplication. */
  sourceRecords: number;
  /** Source rows collapsed into an existing canonical asset. */
  deduplicatedRecords: number;
}

export interface FilingTrendPoint {
  year: number;
  trademarks: number;
  patents: number;
}

export interface DistributionSlice {
  key: string;
  label: string;
  count: number;
}

export interface ActivityItem {
  id: string;
  at: string;
  label: string;
  detail: string;
  assetId?: string | undefined;
}

export interface IpProfile {
  entity: Entity;
  owners: Owner[];
  assets: IpAsset[];
  sourceRecords: SourceRecord[];
  assignments: AssignmentEvent[];
  families: PatentFamily[];
  registers: Register[];
  discrepancies: Discrepancy[];
  metrics: Metrics;
  filingTrend: FilingTrendPoint[];
  typeDistribution: DistributionSlice[];
  statusDistribution: DistributionSlice[];
  jurisdictionFootprint: DistributionSlice[];
  ownerBreakdown: DistributionSlice[];
  recentActivity: ActivityItem[];
  /** Earliest and latest filing year covered by the retrieved records. */
  coverage: { fromYear: number; toYear: number; registers: number };
  lastCheckedAt: string;
  /**
   * Counted, not asserted. A profile that mixes live and seeded records must
   * never be labelled wholly one or the other, so the UI reads these numbers
   * rather than a single flag.
   */
  provenance: SourceProvenance;
  /**
   * Asset types no source was searched for. A count of zero for one of these is
   * "not checked", NOT "none found" — the two are indistinguishable in the
   * number alone, so the distinction has to travel with the profile.
   */
  uncheckedAssetTypes?: AssetType[] | undefined;
  /** True only when EVERY record in the profile is demo data. */
  isDemo: boolean;
}

export type SourceMode = "demo" | "live" | "mixed";

export interface SourceProvenance {
  demoRecords: number;
  liveRecords: number;
  mode: SourceMode;
}

/** Derives the provenance summary from the records actually retrieved. */
export function summarizeProvenance(records: Array<{ isDemo: boolean }>): SourceProvenance {
  const demoRecords = records.filter((r) => r.isDemo).length;
  const liveRecords = records.length - demoRecords;
  return {
    demoRecords,
    liveRecords,
    // An empty set is NOT seeded data. Reporting "demo" for zero records would
    // put a demo badge on an empty live result — a claim about origin made
    // where there is no record to have an origin.
    mode: demoRecords === 0 ? "live" : liveRecords === 0 ? "demo" : "mixed",
  };
}

export interface SavedProfile {
  entityId: string;
  displayName: string;
  savedAt: string;
  lastCheckedAt: string;
  assetCount: number;
}

/**
 * ONE REGISTER RECORD, KEPT.
 *
 * A `SavedProfile` is an ENTITY — an id, a display name and a count of what
 * that company holds. A reader looking at UP BY JAWBONE has none of those: a
 * mark reached from a landscape is canonicalized under the synthetic entity
 * `tm-landscape`, which has no profile at all, and that dead end is the whole
 * reason `/mark/$serial` exists. Bending `SavedProfile` around it would put an
 * empty `entityId` into a type whose entire value is that it is never empty.
 *
 * SO A SAVED RECORD IS A KIND AND A NUMBER, exactly as a watch is. Those are
 * the handles the registers are keyed by and the only things prop can re-ask
 * with — which is what makes the row a POINTER rather than a copy, the same
 * promise `/saved` already makes about a profile.
 *
 * AND IT DELIBERATELY DOES NOT STORE A STATUS. `assetCount` on a profile is a
 * count as it stood when it was pinned and reads as one. A status is the fact
 * that MOVES — it is the entire reason § Watching a record exists — so a stored
 * "Registered" beside a mark cancelled since would be a wrong answer printed
 * confidently, on a list whose heading promises nothing here goes stale. The
 * status is on the record, one tap away, retrieved.
 */
export interface SavedRecord {
  /** Which register keys this number. Decides the destination and the glyph. */
  kind: "mark" | "patent";
  /** A US serial number, or a patent application number. Stored upper-cased. */
  number: string;
  /** The mark's own words, or the invention's title. Absent on a design-only mark. */
  label?: string | undefined;
  /** The register's own spelling of the recorded owner, when the surface had one. */
  owner?: string | undefined;
  savedAt: string;
}

/**
 * The identity of a saved record.
 *
 * ONE DEFINITION, ASKED RATHER THAN REPRODUCED — invariant 5 arriving at a
 * bookmark list. The store de-duplicates on it, the button asks it whether this
 * record is already kept, and the remote table's uniqueness constraint is the
 * same pair of columns. A second spelling in any one of those three is how
 * pressing Save twice starts accumulating rows.
 *
 * Upper-cased because a register number is case-insensitive and `RE47533` is
 * `re47533` — the rule `WatchButton` already applies when it asks whether a
 * record is watched.
 */
export const savedRecordKey = (kind: SavedRecord["kind"], number: string): string =>
  `${kind}:${number.trim().toUpperCase()}`;

/**
 * What KIND of IP a search was about.
 *
 * Recorded because the input already decided it and the row threw it away. A
 * history of "Fitstar / Firstar / Spots / Staytooned" says nothing about which
 * of those was a mark check, which was a patent question and which was a
 * serial; the reading under the box had all of it and none of it survived the
 * write.
 *
 * `both` is the ordinary case rather than a fallback: an unqualified name runs
 * the mark landscape AND the owner route into the patent register, which is
 * one natural answer from each.
 */
export type SearchSubject = "marks" | "patents" | "both" | "check" | "record";

export interface RecentSearch {
  /** What was typed into the box. Always present; it is the search itself. */
  query: string;
  /**
   * The entity that was actually reached.
   *
   * `pushRecent` de-duplicates on the entity where there is one, so two such
   * rows can only ever be two DIFFERENT companies — a history labelled by
   * `query` alone showed "Pixate" twice, opening two unrelated profiles. The
   * row leads with this and drops `query` underneath only when the two differ.
   *
   * Optional because entries written before it existed are still in browsers.
   */
  displayName?: string | undefined;
  /**
   * OPTIONAL, AND THAT IS THE WHOLE FIX.
   *
   * It used to be required, which quietly made this "recent COMPANIES" rather
   * than "recent searches": `pushRecent` was only ever called when somebody
   * picked a candidate out of the resolution list, so a term search, a serial
   * lookup and a pasted article all left nothing behind. A reader who had
   * searched a dozen names and opened one profile saw a history of one row.
   *
   * Present means the search reached a company and the row opens its profile.
   * Absent means it did not, and the row re-runs the search instead — which is
   * the honest destination, because that is all there was.
   */
  entityId?: string | undefined;
  at: string;
  /**
   * The research job this search started, when it started one.
   *
   * WRITTEN SINCE THE BEGINNING AND READ BY NOTHING — which is why a session of
   * real searching showed one unfinished-research card and six inert history
   * lines. The card and the row were two views of the same search and neither
   * knew about the other.
   */
  researchId?: string | undefined;
  /** Which registers the search asked about. Absent on rows written before it. */
  subject?: SearchSubject | undefined;
}

export interface ShareLink {
  token: string;
  entityId: string;
  createdAt: string;
  scope: "overview" | "full";
}

/* ---------- asset explorer ---------- */

export interface AssetFilters {
  q: string;
  type: "all" | AssetType;
  status: "all" | StatusBucket;
  ownerId: "all" | string;
  jurisdiction: "all" | string;
  filingYear: "all" | string;
  classification: "all" | string;
  assignmentHistory: "all" | "with" | "without";
  confidence: "all" | Confidence;
  conflicts: "all" | "unresolved";
}

export const emptyFilters: AssetFilters = {
  q: "",
  type: "all",
  status: "all",
  ownerId: "all",
  jurisdiction: "all",
  filingYear: "all",
  classification: "all",
  assignmentHistory: "all",
  confidence: "all",
  conflicts: "all",
};

export type AssetSortKey = "filed-desc" | "filed-asc" | "title-asc" | "status" | "type";

/* ---------- registration handoff ---------- */

export interface RegistrationDraft {
  mark: string;
  markType: "standard-character" | "design" | "sound" | "trade-dress";
  designDescription: string;
  ownerName: string;
  ownerType: "individual" | "llc" | "corporation" | "partnership" | "nonprofit";
  ownerDomicile: string;
  contactName: string;
  email: string;
  phone: string;
  goodsServices: string;
  niceClass: string;
  basis: "use" | "intent";
  firstUseAnywhere: string;
  firstUseInCommerce: string;
  specimenDescription: string;
  hasForeignFiling: boolean;
  foreignJurisdiction: string;
  foreignApplicationNumber: string;
  foreignFilingDate: string;
  isRepresented: boolean;
  attorneyName: string;
  attorneyFirm: string;
  attorneyEmail: string;
  attorneyBarState: string;
}

export const emptyRegistrationDraft: RegistrationDraft = {
  mark: "",
  markType: "standard-character",
  designDescription: "",
  ownerName: "",
  ownerType: "llc",
  ownerDomicile: "",
  contactName: "",
  email: "",
  phone: "",
  goodsServices: "",
  niceClass: "",
  basis: "use",
  firstUseAnywhere: "",
  firstUseInCommerce: "",
  specimenDescription: "",
  hasForeignFiling: false,
  foreignJurisdiction: "",
  foreignApplicationNumber: "",
  foreignFilingDate: "",
  isRepresented: false,
  attorneyName: "",
  attorneyFirm: "",
  attorneyEmail: "",
  attorneyBarState: "",
};
