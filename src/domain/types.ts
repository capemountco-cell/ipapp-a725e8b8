/**
 * prop — typed domain models.
 *
 * These models are transport-agnostic. Demo adapters in src/services/* produce
 * them today; live USPTO / patent / assignment adapters and a database can
 * produce the same shapes later without any UI change.
 */

export type AssetType = "trademark" | "patent";

export type AssetStatus =
  | "registered"
  | "pending"
  | "allowed"
  | "abandoned"
  | "expired"
  | "cancelled"
  | "granted";

export type StatusBucket = "active" | "pending" | "inactive";

export type Confidence = "high" | "medium" | "low";

export interface Source {
  id: string;
  label: string;
  register: "USPTO TSDR" | "USPTO Patent Center" | "USPTO Assignments" | "WIPO Global Brand DB" | "EUIPO" | "Company disclosure";
  url: string;
  retrievedAt: string;
  isDemo: boolean;
}

export interface Owner {
  id: string;
  name: string;
  legalForm?: string | undefined;
  jurisdictionOfFormation?: string | undefined;
  aliases: string[];
  role: "recorded-owner" | "original-applicant" | "assignee" | "assignor";
}

export interface AssignmentEvent {
  id: string;
  recordedAt: string;
  executedAt?: string | undefined;
  conveyance: string;
  assignorName: string;
  assigneeName: string;
  reelFrame?: string | undefined;
  sourceId: string;
}

export interface StatusEvent {
  id: string;
  at: string;
  code: string;
  description: string;
}

export interface PatentFamily {
  id: string;
  label: string;
  memberCount: number;
}

export interface Discrepancy {
  id: string;
  severity: "info" | "warning";
  summary: string;
  detail: string;
}

export interface IpAsset {
  id: string;
  entityId: string;
  type: AssetType;
  title: string;
  status: AssetStatus;
  statusBucket: StatusBucket;
  recordedOwnerId: string;
  originalOwnerId: string;
  jurisdiction: string;
  serialNumber?: string | undefined;
  registrationNumber?: string | undefined;
  applicationNumber?: string | undefined;
  publicationNumber?: string | undefined;
  filingDate: string;
  registrationDate?: string | undefined;
  filingYear: number;
  niceClasses?: string[] | undefined;
  goodsAndServices?: string | undefined;
  familyId?: string | undefined;
  abstract?: string | undefined;
  confidence: Confidence;
  lastVerifiedAt: string;
  sourceIds: string[];
  assignmentIds: string[];
  statusEvents: StatusEvent[];
  discrepancyIds: string[];
  isDemo: true;
}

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
  legalForm?: string | undefined;
  jurisdictionOfFormation?: string | undefined;
  aliases: EntityAlias[];
  relationships: EntityRelationship[];
  summary: string;
  ownerIds: string[];
  isEcosystem: boolean;
}

export interface Candidate {
  entityId: string;
  title: string;
  subtitle: string;
  aliasPreview: string[];
  recordHint: string;
  matchStrength: Confidence;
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
  | "quantify";

export type JobStepState = "queued" | "running" | "complete" | "partial" | "failed";

export interface ResearchStep {
  id: JobStepId;
  label: string;
  detail: string;
  state: JobStepState;
  startedAt?: string | undefined;
  finishedAt?: string | undefined;
  resultSummary?: string | undefined;
  retryable?: boolean | undefined;
}

export type JobState = "running" | "done" | "needs-attention";

export interface ResearchJob {
  id: string;
  query: string;
  entityId: string;
  scope: "legal-entity" | "ecosystem";
  createdAt: string;
  startedAt: number;
  retriedInternationalAt?: number | undefined;
  skippedInternational?: boolean | undefined;
  steps: ResearchStep[];
  state: JobState;
}

export interface Finding {
  id: string;
  kind: "conflict" | "gap" | "note";
  title: string;
  detail: string;
  assetIds: string[];
}

/* ---------- quantification ---------- */

export interface Metrics {
  identifiableAssets: number;
  trademarks: number;
  patents: number;
  active: number;
  pending: number;
  inactive: number;
  jurisdictions: number;
  recordedOwnerEntities: number;
  assignmentEvents: number;
  ownershipClarityPct: number;
  highConfidence: number;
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

export interface IpProfile {
  entity: Entity;
  owners: Owner[];
  assets: IpAsset[];
  assignments: AssignmentEvent[];
  families: PatentFamily[];
  sources: Source[];
  discrepancies: Discrepancy[];
  findings: Finding[];
  metrics: Metrics;
  filingTrend: FilingTrendPoint[];
  typeDistribution: DistributionSlice[];
  jurisdictionFootprint: DistributionSlice[];
  ownerBreakdown: DistributionSlice[];
  recentActivity: Array<{ id: string; at: string; label: string; detail: string; assetId?: string }>;
  lastCheckedAt: string;
  isDemo: true;
}

export interface SavedProfile {
  entityId: string;
  displayName: string;
  savedAt: string;
  lastCheckedAt: string;
  assetCount: number;
}

export interface RecentSearch {
  query: string;
  entityId: string;
  at: string;
  researchId?: string | undefined;
}

export interface ShareLink {
  token: string;
  entityId: string;
  createdAt: string;
  scope: "overview" | "full";
}

export interface AssetFilters {
  q: string;
  type: "all" | AssetType;
  status: "all" | StatusBucket;
  ownerId: "all" | string;
  jurisdiction: "all" | string;
  filingYear: "all" | string;
  niceClass: "all" | string;
  assignmentHistory: "all" | "with" | "without";
  confidence: "all" | Confidence;
}

export const emptyFilters: AssetFilters = {
  q: "",
  type: "all",
  status: "all",
  ownerId: "all",
  jurisdiction: "all",
  filingYear: "all",
  niceClass: "all",
  assignmentHistory: "all",
  confidence: "all",
};

/* ---------- registration handoff ---------- */

export interface RegistrationDraft {
  mark: string;
  markType: "standard-character" | "design";
  ownerName: string;
  ownerType: "individual" | "llc" | "corporation" | "partnership";
  ownerState: string;
  goodsServices: string;
  niceClass: string;
  basis: "use" | "intent";
  firstUseDate: string;
  specimenDescription: string;
  email: string;
}

export const emptyRegistrationDraft: RegistrationDraft = {
  mark: "",
  markType: "standard-character",
  ownerName: "",
  ownerType: "llc",
  ownerState: "",
  goodsServices: "",
  niceClass: "",
  basis: "use",
  firstUseDate: "",
  specimenDescription: "",
  email: "",
};
