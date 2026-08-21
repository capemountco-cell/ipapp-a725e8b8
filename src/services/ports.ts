/**
 * Integration ports.
 *
 * Every external data source prop will ever talk to enters through one of these
 * interfaces. The live USPTO adapter (src/services/live/) implements the ones
 * that are wired up today; the rest are the shape an international adapter has
 * to satisfy, so adding EUIPO or WIPO changes no UI.
 *
 * Signatures are async because live adapters do network I/O. Read
 * README.md § Integrations for what each live adapter needs.
 */
import type {
  AssignmentEvent,
  Candidate,
  Confidence,
  Discrepancy,
  Entity,
  IpAsset,
  IpProfile,
  Metrics,
  Owner,
  Register,
  SourceRecord,
} from "@/domain/types";

/** Provenance every adapter must declare, so the UI can label its output. */
export interface AdapterMeta {
  id: string;
  label: string;
  /** True when the adapter returns anything that is not a fresh retrieval. */
  isDemo: boolean;
  registers: Register[];
}

export interface RegisterQuery {
  /** Owner strings to search the register under, already normalized. */
  ownerNames: string[];
  entityId: string;
}

/** USPTO trademark search + status (TSDR / trademark search API). */
export interface TrademarkSearchPort {
  readonly meta: AdapterMeta;
  searchTrademarks(query: RegisterQuery): Promise<SourceRecord[]>;
}

/** USPTO patent search (Patent Center / PatentsView / Open Data). */
export interface PatentSearchPort {
  readonly meta: AdapterMeta;
  searchPatents(query: RegisterQuery): Promise<SourceRecord[]>;
}

/** USPTO assignment records (Patent + Trademark Assignment APIs). */
export interface AssignmentSearchPort {
  readonly meta: AdapterMeta;
  searchAssignments(query: RegisterQuery): Promise<AssignmentEvent[]>;
}

/** WIPO / EUIPO / UKIPO enrichment for cross-border counterparts. */
export interface InternationalEnrichmentPort {
  readonly meta: AdapterMeta;
  enrich(query: RegisterQuery): Promise<SourceRecord[]>;
}

/** Query string -> candidate legal entities. Never merges candidates silently. */
export interface EntityResolutionPort {
  resolve(query: string): Promise<Candidate[]>;
  getEntity(entityId: string): Promise<Entity | undefined>;
  listEntities(): Promise<Entity[]>;
  /** Example queries that exercise the adapter's coverage. */
  examples(): Promise<Array<{ query: string; note: string }>>;
}

/** Owner-string normalization and directory lookup. */
export interface OwnerNormalizationPort {
  /** Owner string -> stable comparison key. Pure and synchronous by design. */
  normalize(rawOwnerName: string): string;
  resolveOwners(keys: string[]): Promise<Owner[]>;
  listOwners(): Promise<Owner[]>;
}

/** Confidence scoring and cross-source discrepancy analysis. */
export interface ConfidenceAnalysisPort {
  scoreAsset(asset: IpAsset, records: SourceRecord[]): Confidence;
  discrepanciesFor(assets: IpAsset[]): Promise<Discrepancy[]>;
}

/** Quantification — the only place headline numbers are produced. */
export interface QuantificationPort {
  metrics(assets: IpAsset[]): Metrics;
  profile(entityId: string): Promise<IpProfile | undefined>;
  asset(assetId: string): Promise<IpAsset | undefined>;
}

/** The full source surface prop needs from one provider. */
export interface IpSourceAdapter
  extends
    TrademarkSearchPort,
    PatentSearchPort,
    AssignmentSearchPort,
    InternationalEnrichmentPort,
    ConfidenceAnalysisPort,
    QuantificationPort {
  readonly entities: EntityResolutionPort;
  readonly owners: OwnerNormalizationPort;
  listRegisters(): Register[];
  listSourceRecords(entityId: string): Promise<SourceRecord[]>;
}
