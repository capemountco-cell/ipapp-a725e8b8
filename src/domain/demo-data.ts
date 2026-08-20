/**
 * Seeded DEMO dataset. Every record here is illustrative and is flagged
 * isDemo. It is shaped exactly like normalized register output so that live
 * adapters can replace this module wholesale.
 */
import type {
  AssignmentEvent,
  AssetStatus,
  Confidence,
  Discrepancy,
  Entity,
  Finding,
  IpAsset,
  Owner,
  PatentFamily,
  Source,
  StatusBucket,
} from "./types";

const RETRIEVED = "2026-08-19T21:40:00.000Z";

export const demoSources: Source[] = [
  { id: "src-tsdr", label: "USPTO TSDR record", register: "USPTO TSDR", url: "https://tsdr.uspto.gov/", retrievedAt: RETRIEVED, isDemo: true },
  { id: "src-patent-center", label: "USPTO Patent Center", register: "USPTO Patent Center", url: "https://patentcenter.uspto.gov/", retrievedAt: RETRIEVED, isDemo: true },
  { id: "src-assignment", label: "USPTO Assignment Search", register: "USPTO Assignments", url: "https://assignment.uspto.gov/", retrievedAt: RETRIEVED, isDemo: true },
  { id: "src-wipo", label: "WIPO Global Brand Database", register: "WIPO Global Brand DB", url: "https://branddb.wipo.int/", retrievedAt: RETRIEVED, isDemo: true },
  { id: "src-euipo", label: "EUIPO eSearch", register: "EUIPO", url: "https://euipo.europa.eu/eSearch/", retrievedAt: RETRIEVED, isDemo: true },
];

export const demoOwners: Owner[] = [
  { id: "own-openai-opco", name: "OpenAI OpCo, LLC", legalForm: "LLC", jurisdictionOfFormation: "Delaware, US", aliases: ["OpenAI LP", "OpenAI, L.P."], role: "recorded-owner" },
  { id: "own-openai-inc", name: "OpenAI, Inc.", legalForm: "Nonprofit corporation", jurisdictionOfFormation: "Delaware, US", aliases: ["OpenAI Inc"], role: "recorded-owner" },
  { id: "own-openai-ireland", name: "OpenAI Ireland Ltd", legalForm: "Private limited company", jurisdictionOfFormation: "Ireland", aliases: ["OpenAI Ireland"], role: "recorded-owner" },
  { id: "own-nike", name: "Nike, Inc.", legalForm: "Corporation", jurisdictionOfFormation: "Oregon, US", aliases: ["NIKE Inc", "Nike USA, Inc."], role: "recorded-owner" },
  { id: "own-microsoft", name: "Microsoft Corporation", legalForm: "Corporation", jurisdictionOfFormation: "Washington, US", aliases: ["Microsoft Corp"], role: "recorded-owner" },
];

export const demoFamilies: PatentFamily[] = [
  { id: "fam-align", label: "Alignment & preference modeling", memberCount: 4 },
  { id: "fam-infer", label: "Inference serving & caching", memberCount: 3 },
  { id: "fam-multimodal", label: "Multimodal encoders", memberCount: 2 },
  { id: "fam-cushion", label: "Cushioning plate geometry", memberCount: 3 },
];

export const demoDiscrepancies: Discrepancy[] = [
  {
    id: "disc-1",
    severity: "warning",
    summary: "Recorded owner differs between register and assignment record",
    detail:
      "The trademark register lists OpenAI, Inc. as recorded owner while the most recent assignment reel names OpenAI OpCo, LLC as assignee. No subsequent register update was found in this demo dataset.",
  },
  {
    id: "disc-2",
    severity: "info",
    summary: "Alias not evidenced by a register record",
    detail: "\"OpenAI LP\" appears in an assignor field but no active record is filed under that exact string.",
  },
  {
    id: "disc-3",
    severity: "warning",
    summary: "International counterpart not confirmed",
    detail: "An EU record with a similar mark was retrieved but the owner string could not be matched with high confidence.",
  },
];

export const demoAssignments: AssignmentEvent[] = [
  { id: "asg-1", recordedAt: "2023-04-18", executedAt: "2023-03-30", conveyance: "Assignment of the entire interest", assignorName: "OpenAI, Inc.", assigneeName: "OpenAI OpCo, LLC", reelFrame: "7104/0912", sourceId: "src-assignment" },
  { id: "asg-2", recordedAt: "2024-01-22", executedAt: "2023-12-19", conveyance: "Assignment of the entire interest", assignorName: "OpenAI, Inc.", assigneeName: "OpenAI OpCo, LLC", reelFrame: "7488/0140", sourceId: "src-assignment" },
  { id: "asg-3", recordedAt: "2024-09-06", conveyance: "Change of name", assignorName: "OpenAI LP", assigneeName: "OpenAI OpCo, LLC", reelFrame: "7802/0311", sourceId: "src-assignment" },
  { id: "asg-4", recordedAt: "2025-02-11", conveyance: "Security interest release", assignorName: "OpenAI OpCo, LLC", assigneeName: "OpenAI OpCo, LLC", reelFrame: "8011/0455", sourceId: "src-assignment" },
  { id: "asg-5", recordedAt: "2019-06-14", conveyance: "Assignment of the entire interest", assignorName: "Nike International Ltd.", assigneeName: "Nike, Inc.", reelFrame: "6612/0781", sourceId: "src-assignment" },
  { id: "asg-6", recordedAt: "2012-11-02", conveyance: "Assignment of the entire interest", assignorName: "Microsoft Corporation", assigneeName: "Microsoft Corporation", reelFrame: "4901/0233", sourceId: "src-assignment" },
];

const bucketFor = (status: AssetStatus): StatusBucket =>
  status === "registered" || status === "granted"
    ? "active"
    : status === "pending" || status === "allowed"
      ? "pending"
      : "inactive";

interface AssetSeed {
  id: string;
  entityId: string;
  type: IpAsset["type"];
  title: string;
  status: AssetStatus;
  owner: string;
  original?: string;
  jurisdiction: string;
  numbers: { serial?: string; registration?: string; application?: string; publication?: string };
  filingDate: string;
  registrationDate?: string;
  classes?: string[];
  goods?: string;
  familyId?: string;
  abstract?: string;
  confidence: Confidence;
  assignments?: string[];
  discrepancies?: string[];
  sources?: string[];
}

const seeds: AssetSeed[] = [
  // ---- OpenAI OpCo, LLC — trademarks
  { id: "tm-openai-word", entityId: "openai-opco", type: "trademark", title: "OPENAI", status: "registered", owner: "own-openai-opco", original: "own-openai-inc", jurisdiction: "United States", numbers: { serial: "88016719", registration: "5723361" }, filingDate: "2018-06-27", registrationDate: "2019-04-09", classes: ["009", "042"], goods: "Downloadable computer software for machine learning; research and development services in the field of artificial intelligence.", confidence: "high", assignments: ["asg-1"], discrepancies: ["disc-1"] },
  { id: "tm-chatgpt", entityId: "openai-opco", type: "trademark", title: "CHATGPT", status: "registered", owner: "own-openai-opco", jurisdiction: "United States", numbers: { serial: "97733259", registration: "7362281" }, filingDate: "2022-12-27", registrationDate: "2023-11-14", classes: ["009", "042"], goods: "Downloadable computer programs for artificial production of human speech and text.", confidence: "high", assignments: ["asg-2"] },
  { id: "tm-gpt4", entityId: "openai-opco", type: "trademark", title: "GPT-4", status: "pending", owner: "own-openai-opco", jurisdiction: "United States", numbers: { serial: "97951500" }, filingDate: "2023-04-05", classes: ["009"], goods: "Downloadable software using machine learning for language generation.", confidence: "medium" },
  { id: "tm-sora", entityId: "openai-opco", type: "trademark", title: "SORA", status: "pending", owner: "own-openai-opco", jurisdiction: "United States", numbers: { serial: "98388900" }, filingDate: "2024-02-15", classes: ["009", "042"], goods: "Software for generating video from text prompts.", confidence: "medium" },
  { id: "tm-dalle", entityId: "openai-opco", type: "trademark", title: "DALL·E", status: "registered", owner: "own-openai-opco", jurisdiction: "United States", numbers: { serial: "97102201", registration: "7016545" }, filingDate: "2021-11-01", registrationDate: "2023-03-21", classes: ["009", "042"], goods: "Image generation software.", confidence: "high", assignments: ["asg-3"] },
  { id: "tm-whisper", entityId: "openai-opco", type: "trademark", title: "WHISPER", status: "abandoned", owner: "own-openai-opco", jurisdiction: "United States", numbers: { serial: "97655480" }, filingDate: "2022-11-01", classes: ["009"], goods: "Speech recognition software.", confidence: "medium" },
  { id: "tm-openai-logo", entityId: "openai-opco", type: "trademark", title: "OpenAI blossom device", status: "registered", owner: "own-openai-opco", jurisdiction: "United States", numbers: { serial: "88016788", registration: "5723362" }, filingDate: "2018-06-27", registrationDate: "2019-04-09", classes: ["042"], goods: "Design mark consisting of a stylised knot device.", confidence: "high" },
  { id: "tm-openai-eu", entityId: "openai-ireland", type: "trademark", title: "OPENAI", status: "registered", owner: "own-openai-ireland", jurisdiction: "European Union", numbers: { serial: "018712452", registration: "018712452" }, filingDate: "2022-05-19", registrationDate: "2022-10-04", classes: ["009", "042"], goods: "Artificial intelligence software and services.", confidence: "medium", discrepancies: ["disc-3"], sources: ["src-euipo", "src-wipo"] },
  { id: "tm-chatgpt-eu", entityId: "openai-ireland", type: "trademark", title: "CHATGPT", status: "pending", owner: "own-openai-ireland", jurisdiction: "European Union", numbers: { serial: "018832019" }, filingDate: "2023-02-08", classes: ["009"], goods: "Conversational software agents.", confidence: "low", discrepancies: ["disc-3"], sources: ["src-euipo"] },
  { id: "tm-openai-uk", entityId: "openai-ireland", type: "trademark", title: "OPENAI", status: "registered", owner: "own-openai-ireland", jurisdiction: "United Kingdom", numbers: { serial: "UK00003812201", registration: "UK00003812201" }, filingDate: "2022-06-02", registrationDate: "2022-11-18", classes: ["042"], goods: "AI research services.", confidence: "medium", sources: ["src-wipo"] },
  { id: "tm-openai-old", entityId: "openai-inc", type: "trademark", title: "OPEN AI", status: "cancelled", owner: "own-openai-inc", jurisdiction: "United States", numbers: { serial: "86901234", registration: "5011122" }, filingDate: "2016-02-09", registrationDate: "2016-08-02", classes: ["042"], goods: "Nonprofit research services.", confidence: "low", discrepancies: ["disc-2"] },

  // ---- OpenAI patents
  { id: "pt-align-1", entityId: "openai-opco", type: "patent", title: "Training language models with human preference feedback", status: "granted", owner: "own-openai-opco", jurisdiction: "United States", numbers: { application: "17/462,881", publication: "US 11,842,204 B2" }, filingDate: "2021-08-31", registrationDate: "2023-12-12", familyId: "fam-align", abstract: "Techniques for fine-tuning a generative language model using ranked human preference signals.", confidence: "high", assignments: ["asg-2"] },
  { id: "pt-align-2", entityId: "openai-opco", type: "patent", title: "Reward model calibration for sequence generation", status: "pending", owner: "own-openai-opco", jurisdiction: "United States", numbers: { application: "18/104,220", publication: "US 2024/0119312 A1" }, filingDate: "2023-01-31", familyId: "fam-align", abstract: "Calibrating a learned reward model to reduce over-optimization during policy training.", confidence: "medium" },
  { id: "pt-infer-1", entityId: "openai-opco", type: "patent", title: "Prefix caching for autoregressive inference servers", status: "granted", owner: "own-openai-opco", jurisdiction: "United States", numbers: { application: "17/889,004", publication: "US 11,995,401 B1" }, filingDate: "2022-08-16", registrationDate: "2024-05-28", familyId: "fam-infer", abstract: "Reuse of attention key-value state across requests sharing a common prompt prefix.", confidence: "high" },
  { id: "pt-infer-2", entityId: "openai-opco", type: "patent", title: "Scheduling heterogeneous accelerator batches", status: "pending", owner: "own-openai-opco", jurisdiction: "United States", numbers: { application: "18/512,770" }, filingDate: "2023-11-17", familyId: "fam-infer", abstract: "Dynamic batching across accelerator types under latency constraints.", confidence: "medium" },
  { id: "pt-multimodal-1", entityId: "openai-opco", type: "patent", title: "Joint text-image embedding with contrastive objectives", status: "granted", owner: "own-openai-opco", original: "own-openai-inc", jurisdiction: "United States", numbers: { application: "17/106,443", publication: "US 11,604,822 B2" }, filingDate: "2020-11-30", registrationDate: "2023-03-14", familyId: "fam-multimodal", abstract: "Contrastive training of paired text and image encoders for retrieval.", confidence: "high", assignments: ["asg-1"], discrepancies: ["disc-1"] },
  { id: "pt-multimodal-2", entityId: "openai-opco", type: "patent", title: "Latent video diffusion with temporal consistency", status: "pending", owner: "own-openai-opco", jurisdiction: "PCT (WIPO)", numbers: { application: "PCT/US2024/012993" }, filingDate: "2024-01-26", familyId: "fam-multimodal", abstract: "Video synthesis using a spatio-temporal latent diffusion process.", confidence: "low", sources: ["src-wipo"] },
  { id: "pt-expired", entityId: "openai-inc", type: "patent", title: "Simulation environment for reinforcement learning agents", status: "expired", owner: "own-openai-inc", jurisdiction: "United States", numbers: { application: "15/402,118", publication: "US 10,242,320 B1" }, filingDate: "2017-01-09", registrationDate: "2019-03-26", abstract: "Distributed simulation harness for training control policies.", confidence: "medium" },

  // ---- Nike
  { id: "tm-nike-word", entityId: "nike", type: "trademark", title: "NIKE", status: "registered", owner: "own-nike", jurisdiction: "United States", numbers: { serial: "72414177", registration: "0978952" }, filingDate: "1972-02-22", registrationDate: "1974-02-19", classes: ["025"], goods: "Footwear and apparel.", confidence: "high", assignments: ["asg-5"] },
  { id: "tm-swoosh", entityId: "nike", type: "trademark", title: "Swoosh device", status: "registered", owner: "own-nike", jurisdiction: "United States", numbers: { serial: "73302741", registration: "1284386" }, filingDate: "1981-03-25", registrationDate: "1984-07-03", classes: ["025"], goods: "Design mark for footwear.", confidence: "high" },
  { id: "tm-jordan", entityId: "nike", type: "trademark", title: "AIR JORDAN", status: "registered", owner: "own-nike", jurisdiction: "United States", numbers: { serial: "73469280", registration: "1370283" }, filingDate: "1984-03-05", registrationDate: "1985-11-12", classes: ["025"], goods: "Athletic footwear.", confidence: "high" },
  { id: "tm-nike-eu", entityId: "nike", type: "trademark", title: "NIKE", status: "registered", owner: "own-nike", jurisdiction: "European Union", numbers: { serial: "000277573", registration: "000277573" }, filingDate: "1996-05-16", registrationDate: "1999-02-01", classes: ["025", "028"], goods: "Footwear, sporting goods.", confidence: "medium", sources: ["src-euipo"] },
  { id: "pt-nike-1", entityId: "nike", type: "patent", title: "Article of footwear with plated cushioning member", status: "granted", owner: "own-nike", jurisdiction: "United States", numbers: { application: "16/402,551", publication: "US 11,109,642 B2" }, filingDate: "2019-05-03", registrationDate: "2021-09-07", familyId: "fam-cushion", abstract: "A midsole with a curved plate embedded in a foam element.", confidence: "high" },
  { id: "pt-nike-2", entityId: "nike", type: "patent", title: "Knitted upper with variable tension zones", status: "granted", owner: "own-nike", jurisdiction: "United States", numbers: { application: "15/778,220", publication: "US 10,743,608 B2" }, filingDate: "2018-05-22", registrationDate: "2020-08-18", familyId: "fam-cushion", abstract: "Upper knit structure with zoned stretch characteristics.", confidence: "medium" },
  { id: "pt-nike-3", entityId: "nike", type: "patent", title: "Automated lacing engine control", status: "pending", owner: "own-nike", jurisdiction: "United States", numbers: { application: "18/220,014" }, filingDate: "2023-07-10", abstract: "Motorised lacing with foot-pressure feedback.", confidence: "low" },
  { id: "tm-nike-abandon", entityId: "nike", type: "trademark", title: "NIKE ADAPT", status: "abandoned", owner: "own-nike", jurisdiction: "United States", numbers: { serial: "88222110" }, filingDate: "2018-12-10", classes: ["009"], goods: "Software for footwear control.", confidence: "medium" },

  // ---- Zune (Microsoft)
  { id: "tm-zune", entityId: "zune", type: "trademark", title: "ZUNE", status: "cancelled", owner: "own-microsoft", jurisdiction: "United States", numbers: { serial: "78943372", registration: "3315261" }, filingDate: "2006-08-03", registrationDate: "2007-10-23", classes: ["009"], goods: "Portable digital media players.", confidence: "high", assignments: ["asg-6"] },
  { id: "tm-zunepass", entityId: "zune", type: "trademark", title: "ZUNE PASS", status: "expired", owner: "own-microsoft", jurisdiction: "United States", numbers: { serial: "77340020", registration: "3576412" }, filingDate: "2007-11-29", registrationDate: "2009-02-17", classes: ["041"], goods: "Music subscription services.", confidence: "medium" },
  { id: "pt-zune", entityId: "zune", type: "patent", title: "Wireless sharing of media between portable devices", status: "expired", owner: "own-microsoft", jurisdiction: "United States", numbers: { application: "11/536,120", publication: "US 8,090,780 B2" }, filingDate: "2006-09-28", registrationDate: "2012-01-03", abstract: "Peer-to-peer transfer of licensed media with usage limits.", confidence: "medium" },
];

const statusEventsFor = (seed: AssetSeed) => {
  const events = [
    { id: `${seed.id}-e1`, at: seed.filingDate, code: "NEW APPLICATION FILED", description: "Application entered the register." },
  ];
  if (seed.registrationDate) {
    events.push({
      id: `${seed.id}-e2`,
      at: seed.registrationDate,
      code: seed.type === "patent" ? "PATENT GRANTED" : "REGISTERED",
      description: seed.type === "patent" ? "Patent issued." : "Mark registered on the Principal Register.",
    });
  }
  if (seed.status === "abandoned") events.push({ id: `${seed.id}-e3`, at: "2024-03-11", code: "ABANDONMENT NOTICE", description: "Abandoned — failure to respond to office action." });
  if (seed.status === "cancelled") events.push({ id: `${seed.id}-e3`, at: "2015-06-05", code: "CANCELLED SEC. 8", description: "Cancelled for failure to file a declaration of use." });
  if (seed.status === "expired") events.push({ id: `${seed.id}-e3`, at: "2021-08-01", code: "EXPIRED", description: "Term ended; no maintenance recorded." });
  if (seed.status === "pending") events.push({ id: `${seed.id}-e3`, at: "2025-05-20", code: "UNDER EXAMINATION", description: "Assigned to an examining attorney / examiner." });
  return events;
};

export const demoAssets: IpAsset[] = seeds.map((seed) => ({
  id: seed.id,
  entityId: seed.entityId,
  type: seed.type,
  title: seed.title,
  status: seed.status,
  statusBucket: bucketFor(seed.status),
  recordedOwnerId: seed.owner,
  originalOwnerId: seed.original ?? seed.owner,
  jurisdiction: seed.jurisdiction,
  serialNumber: seed.numbers.serial,
  registrationNumber: seed.numbers.registration,
  applicationNumber: seed.numbers.application,
  publicationNumber: seed.numbers.publication,
  filingDate: seed.filingDate,
  registrationDate: seed.registrationDate,
  filingYear: Number(seed.filingDate.slice(0, 4)),
  niceClasses: seed.classes,
  goodsAndServices: seed.goods,
  familyId: seed.familyId,
  abstract: seed.abstract,
  confidence: seed.confidence,
  lastVerifiedAt: RETRIEVED,
  sourceIds: seed.sources ?? [seed.type === "patent" ? "src-patent-center" : "src-tsdr", "src-assignment"],
  assignmentIds: seed.assignments ?? [],
  statusEvents: statusEventsFor(seed),
  discrepancyIds: seed.discrepancies ?? [],
  isDemo: true,
}));

export const demoEntities: Entity[] = [
  {
    id: "openai-opco",
    displayName: "OpenAI OpCo, LLC",
    canonicalName: "OpenAI OpCo, LLC",
    legalForm: "Limited liability company",
    jurisdictionOfFormation: "Delaware, US",
    aliases: [
      { value: "OpenAI", kind: "brand" },
      { value: "OpenAI LP", kind: "former" },
      { value: "ChatGPT", kind: "product" },
    ],
    relationships: [
      { relatedEntityId: "openai-inc", relatedName: "OpenAI, Inc.", kind: "affiliate", note: "Named as assignor on multiple recorded assignments.", certainty: "asserted-by-record" },
      { relatedEntityId: "openai-ireland", relatedName: "OpenAI Ireland Ltd", kind: "affiliate", note: "Holds EU/UK counterparts of several marks.", certainty: "inferred" },
    ],
    summary: "Operating company recorded as owner on the majority of current US filings in this demo dataset.",
    ownerIds: ["own-openai-opco"],
    isEcosystem: false,
  },
  {
    id: "openai-inc",
    displayName: "OpenAI, Inc.",
    canonicalName: "OpenAI, Inc.",
    legalForm: "Nonprofit corporation",
    jurisdictionOfFormation: "Delaware, US",
    aliases: [{ value: "Open AI", kind: "former" }, { value: "OpenAI Nonprofit", kind: "brand" }],
    relationships: [{ relatedEntityId: "openai-opco", relatedName: "OpenAI OpCo, LLC", kind: "affiliate", note: "Assignee of records originally filed by this entity.", certainty: "asserted-by-record" }],
    summary: "Original applicant on early filings; several records were later assigned away.",
    ownerIds: ["own-openai-inc"],
    isEcosystem: false,
  },
  {
    id: "openai-ireland",
    displayName: "OpenAI Ireland Ltd",
    canonicalName: "OpenAI Ireland Ltd",
    legalForm: "Private limited company",
    jurisdictionOfFormation: "Ireland",
    aliases: [{ value: "OpenAI Ireland", kind: "abbreviation" }],
    relationships: [{ relatedEntityId: "openai-opco", relatedName: "OpenAI OpCo, LLC", kind: "affiliate", note: "Shares brand strings across jurisdictions.", certainty: "inferred" }],
    summary: "Recorded owner on EU and UK counterparts in this demo dataset.",
    ownerIds: ["own-openai-ireland"],
    isEcosystem: false,
  },
  {
    id: "openai-ecosystem",
    displayName: "OpenAI (brand ecosystem)",
    canonicalName: "OpenAI OpCo, LLC and related recorded owners",
    aliases: [
      { value: "OpenAI", kind: "brand" },
      { value: "ChatGPT", kind: "product" },
      { value: "DALL·E", kind: "product" },
      { value: "Sora", kind: "product" },
    ],
    relationships: [
      { relatedEntityId: "openai-opco", relatedName: "OpenAI OpCo, LLC", kind: "affiliate", note: "Primary US recorded owner.", certainty: "asserted-by-record" },
      { relatedEntityId: "openai-inc", relatedName: "OpenAI, Inc.", kind: "affiliate", note: "Historic applicant.", certainty: "asserted-by-record" },
      { relatedEntityId: "openai-ireland", relatedName: "OpenAI Ireland Ltd", kind: "affiliate", note: "International counterparts.", certainty: "inferred" },
    ],
    summary: "Combined view across every recorded owner string matched to the OpenAI brand.",
    ownerIds: ["own-openai-opco", "own-openai-inc", "own-openai-ireland"],
    isEcosystem: true,
  },
  {
    id: "nike",
    displayName: "Nike, Inc.",
    canonicalName: "Nike, Inc.",
    legalForm: "Corporation",
    jurisdictionOfFormation: "Oregon, US",
    aliases: [{ value: "Nike USA, Inc.", kind: "legal" }, { value: "Swoosh", kind: "brand" }, { value: "Air Jordan", kind: "product" }],
    relationships: [{ relatedName: "Nike International Ltd.", kind: "successor", note: "Appears as assignor on a recorded assignment.", certainty: "asserted-by-record" }],
    summary: "Footwear and apparel group with both brand and utility filings in this demo dataset.",
    ownerIds: ["own-nike"],
    isEcosystem: false,
  },
  {
    id: "zune",
    displayName: "Zune (Microsoft Corporation)",
    canonicalName: "Microsoft Corporation",
    legalForm: "Corporation",
    jurisdictionOfFormation: "Washington, US",
    aliases: [{ value: "Zune", kind: "product" }, { value: "Zune Pass", kind: "product" }],
    relationships: [{ relatedName: "Microsoft Corporation", kind: "parent", note: "Recorded owner of all Zune-branded records.", certainty: "asserted-by-record" }],
    summary: "A discontinued product line — useful for seeing inactive-status records.",
    ownerIds: ["own-microsoft"],
    isEcosystem: false,
  },
];

export const ecosystemMembers: Record<string, string[]> = {
  "openai-ecosystem": ["openai-opco", "openai-inc", "openai-ireland"],
};

export const demoFindings: Finding[] = [
  {
    id: "find-1",
    kind: "conflict",
    title: "Register owner and latest assignment disagree",
    detail: "Two records still show OpenAI, Inc. on the register while a later recorded assignment names OpenAI OpCo, LLC. Treat the register value as the recorded owner until a chain-of-title update appears.",
    assetIds: ["tm-openai-word", "pt-multimodal-1"],
  },
  {
    id: "find-2",
    kind: "gap",
    title: "International counterpart unmatched",
    detail: "An EU filing for CHATGPT could not be matched to a US owner string above the confidence threshold.",
    assetIds: ["tm-chatgpt-eu"],
  },
  {
    id: "find-3",
    kind: "note",
    title: "Alias with no live record",
    detail: "\"OpenAI LP\" appears only in an assignor field; no live record is filed under it.",
    assetIds: ["tm-openai-old"],
  },
];
