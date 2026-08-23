/**
 * Fills the local copy of the US trademark register from USPTO's own bulk data:
 * `prop_marks`, `prop_mark_owners`, `prop_mark_statements` and, until cutover,
 * `prop_design_index`.
 *
 * ALL FOUR COME OUT OF ONE PASS, and that is the point rather than a
 * convenience. `<case-file-owners>` and `<case-file-statements>` are CHILDREN
 * of the case file — nested inside the very record this script already splits
 * on — so the expensive thing here, 60 GB of XML over many hours, is the same
 * run whether it extracts one element or three. Landing them separately would
 * pay that cost three times for data that was in hand on the first.
 *
 * IT KEEPS EVERY RECORD NOW, NOT ONE IN FIVE. The original run existed to build
 * a design-code index, so it dropped any mark with no design classification —
 * correct for that table and exactly wrong for the question the product asks
 * most often. "How many US marks read this term?" cannot be answered from the
 * fifth of the register that happens to carry a picture.
 *
 * So the spine came first and the index became a projection of it. Three things
 * fall out, in order of how much they matter:
 *
 * 1. An EXACT term count. `matchTerm` is a phrase rule over whole words and has
 *    always run in TypeScript over whatever a fuzzy third-party page-walk
 *    handed it — an index whose `total_hits` saturates at exactly 1000. Over
 *    `prop_marks` the candidate set is the whole register.
 * 2. The DESCRIPTIVENESS signal. `<supplemental-register-in>` and
 *    `<section-2f-in>` are USPTO recording that a mark was found merely
 *    descriptive. A fact prop can count, never a judgement prop makes.
 * 3. Quota. Owner search, mark search and serial lookup stop being metered.
 *
 * WHY THIS REPLACED THE MARKBASE INGEST. The design index is the retrieval half
 * of the logo search, and retrieval is what decides whether an answer is
 * possible at all — a model can only rank marks it was handed. Built through
 * the trademark index it was hopeless arithmetic: ten rows a page, a thousand
 * requests a month, so a year of quota buys 120,000 marks and the register
 * holds 14.2 million. It reached 961.
 *
 * USPTO publishes the whole thing. `TRTYRAP` — "Trademark Full Text XML Data
 * (No Images) – Annual Applications" — covers APR 1884 to DEC 2025 in 91 zip
 * files and states its own contents: word mark, serial number, registration
 * number, filing date, status code, classification numbers and DESIGN SEARCH
 * CODES. It needs no new vendor and no new credential: the same
 * `USPTO_ODP_API_KEY` the patent adapter already uses opens it.
 *
 * FOUR THINGS ABOUT THE DATA, EACH ESTABLISHED BY RUNNING THIS.
 *
 * 1. **The XML is ~110x its zip and must never be written to disk.** One 5.9 MB
 *    archive expands to 659 MB, so the full set is well over a terabyte
 *    unpacked. Everything here streams: `unzip -p` to a pipe, split on the
 *    record delimiter, each record released as soon as it is read.
 * 2. **The partitions are ordered by serial number, and the low ones are not
 *    modern marks.** Partition 03 holds 155,000 case files in the 60-series and
 *    ZERO design classifications — a run that sampled from the front would
 *    conclude the dataset has no design codes in it.
 * 3. **A download answers `302` to a storage host.** Without following the
 *    redirect you get a 632-byte document that is not a zip, and `unzip`
 *    reports a corrupt archive rather than a bad request.
 * 4. **`design-searches` is optional and usually absent.** Roughly one mark in
 *    twenty carries codes in the newest partition. That is a property of the
 *    register, not a failed parse, so the run reports both numbers.
 * 5. **`<status-code>` IS NOT UNIQUE WITHIN A RECORD.** It appears once in
 *    `<case-file-header>` and again in every `<classification>`, in two
 *    unrelated vocabularies. Scanning the whole record for the first match
 *    reads correctly only because USPTO happens to emit the header first, so
 *    every header field here is taken from the header BLOCK. Reading a class
 *    status as a mark status would report a live registration as something
 *    else, which is the failure § Live sources rule 7 exists to prevent.
 *
 * HOW TO RUN IT.
 *
 *     USPTO_ODP_API_KEY=... \
 *     SUPABASE_URL=... \
 *     SUPABASE_SERVICE_ROLE_KEY=... \
 *     bun run scripts/ingest-uspto-bulk.ts
 *
 * Options, all through the environment:
 *
 *     PARTITIONS=45,46,47   only these partitions, in this order
 *     FROM=40 TO=60         a range instead
 *     DRY_RUN=1             parse and count, write nothing
 *     STATEMENTS=all        store every statement category, not only the
 *                           descriptiveness slice (D0, D1, TF)
 *
 * The service role bypasses row level security, which is exactly why ingestion
 * uses it and why nothing else may. `prop_marks` and `prop_design_index` both
 * have a read policy and NO write policy by design: a visitor who could insert
 * there could put anything into what the product presents as the register.
 *
 * BOTH TABLES ARE WRITTEN DURING THE OVERLAP, and that is deliberate rather
 * than transitional debt. The logo search is the one flow where retrieval
 * decides whether an answer exists at all, and pointing it at an empty
 * `prop_marks` would surface as "nothing resembles your logo" — a confident
 * finding from a search that never ran. The design index goes away once the
 * spine is populated and verified, in its own change.
 *
 * RESUMABLE, because a full run is long. Every partition is upserted on
 * `serial_number`, so re-running one costs time and changes nothing else — and
 * a run that dies halfway is continued by naming the partitions it did not
 * reach.
 */
export {};

import { createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { spawn } from "node:child_process";

/* ---------- configuration ---------- */

const PRODUCT = "TRTYRAP";
const ODP = "https://api.uspto.gov/api/v1/datasets";

/** Rows per upsert. Large enough to be few requests, small enough to retry. */
const BATCH = 2_000;

/** Where a partition is downloaded to, one at a time and deleted after. */
const WORK = "/tmp/prop-uspto-bulk";

const env = (name: string): string => process.env[name] ?? "";

const usptoKey = env("USPTO_ODP_API_KEY");
const supabaseUrl = (env("SUPABASE_URL") || env("PROP_SUPABASE_URL")).replace(/\/$/, "");
const serviceRole = env("SUPABASE_SERVICE_ROLE_KEY");
const dryRun = env("DRY_RUN") === "1";

/* ---------- the record shape ---------- */

/**
 * One row of the register spine — see `0011_prop_marks.sql` for what each
 * column is for and why the register flags are the load-bearing part.
 */
export interface MarkRow {
  serial_number: string;
  word_mark: string | null;
  owner_name: string | null;
  status_code: string | null;
  registration_number: string | null;
  filing_date: string | null;
  registration_date: string | null;
  abandonment_date: string | null;
  mark_drawing_code: string | null;
  nice_classes: string[];
  design_codes: string[];
  supplemental_register: boolean;
  supplemental_register_amended: boolean;
  principal_register_amended: boolean;
  section_2f: boolean;
  section_2f_in_part: boolean;
}

/** One recorded owner, at one point in a mark's chain of title. */
export interface OwnerRow {
  serial_number: string;
  party_type: string;
  entry_number: string;
  name: string | null;
  legal_entity_type_code: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
}

/** One case-file statement — a disclaimer, a 2(f) limitation, a recitation. */
export interface StatementRow {
  serial_number: string;
  type_code: string;
  ordinal: number;
  statement_text: string | null;
}

/** The narrower row `prop_design_index` takes, derived from the one above. */
export interface IndexRow {
  serial_number: string;
  word_mark: string | null;
  owner_name: string | null;
  status: string | null;
  nice_classes: string[];
  codes: string[];
}

/* ---------- streaming parse ---------- */

/**
 * The header block, which is where every scalar about the mark itself lives.
 *
 * SCOPING TO IT IS NOT TIDINESS. `<status-code>` appears inside
 * `<case-file-header>` AND inside every `<classification>`, with completely
 * different vocabularies — 800 means "registered" on the header and 6 means
 * something else entirely on a class. `<status-date>` collides the same way.
 * Scanning the whole record for the first match happens to work only because
 * USPTO emits the header first, which is a property of the file's current
 * ordering and not of its schema. Reading a class status as a mark status
 * would misreport whether a right is alive, which is the one thing § Live
 * sources rule 7 exists to prevent.
 */
const header = (xml: string): string =>
  /<case-file-header>([\s\S]*?)<\/case-file-header>/.exec(xml)?.[1] ?? "";

/**
 * A USPTO boolean, read by VALUE rather than by presence.
 *
 * The file writes these flags as a single character and emits the element even
 * when the answer is no, so treating presence as truth would mark every record
 * as sitting on the Supplemental Register. Strict on purpose: anything that is
 * not an affirmative token is false, because a wrongly-set descriptiveness flag
 * is a claim about somebody's mark that the register never made.
 */
export function flag(block: string, element: string): boolean {
  const raw = new RegExp(`<${element}>([^<]*)</${element}>`).exec(block)?.[1]?.trim();
  return raw === "T" || raw === "t" || raw === "1" || raw === "Y" || raw === "true";
}

/**
 * `YYYYMMDD` to an ISO date, or null.
 *
 * USPTO writes an absent date as `00000000` rather than omitting the element,
 * and Postgres rejects that outright — so without this the first record with an
 * unregistered mark fails the whole batch. A zero month or day is the same
 * thing said differently and is refused for the same reason.
 */
export function usptoDate(value: string | undefined): string | null {
  const digits = (value ?? "").trim();
  if (!/^\d{8}$/.test(digits)) return null;
  const [year, month, day] = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)];
  if (year === "0000" || month === "00" || day === "00") return null;
  return `${year}-${month}-${day}`;
}

/**
 * Reads one case-file element's raw XML into a spine row.
 *
 * Deliberately a string scan over ONE record rather than a DOM parse of the
 * file: the file does not fit in memory, and a record does. The caller splits
 * the stream on `</case-file>`, which the format guarantees is unique per
 * record — there is no nesting of case files.
 *
 * RETURNS A ROW FOR EVERY RECORD NOW, where it used to return one only for the
 * ~20% carrying design codes. That filter was correct while the only consumer
 * was a design-code index and is wrong for a table whose entire purpose is to
 * be able to say how many marks read a term. `designRow` below reapplies it for
 * the consumer that still wants it.
 */
export function parseCaseFile(xml: string): MarkRow | undefined {
  // The index is keyed on it. A row without one cannot be upserted and cannot
  // be linked back to the register.
  const serial = /<serial-number>(\d+)<\/serial-number>/.exec(xml)?.[1];
  if (!serial) return undefined;

  const head = header(xml);

  const codes = [...xml.matchAll(/<code>([^<]+)<\/code>/g)]
    .map((m) => (m[1] ?? "").trim())
    // A code is always six digits. Anything else is a parse landing in the
    // wrong element, and an invented code is worse than a missing one.
    .filter((code) => /^\d{6}$/.test(code));

  const classes = [...xml.matchAll(/<international-code>(\d{3})<\/international-code>/g)].map(
    (m) => m[1] ?? "",
  );

  return {
    serial_number: serial,
    word_mark: text(/<mark-identification>([^<]*)<\/mark-identification>/.exec(head)?.[1]),
    // The FIRST recorded owner. The chain of title is a different question and
    // this table answers "what does this mark look like", not "who owns it".
    owner_name: text(/<party-name>([^<]*)<\/party-name>/.exec(xml)?.[1]),
    status_code: text(/<status-code>(\d+)<\/status-code>/.exec(head)?.[1]),
    // Outside the header: USPTO puts the registration number on the case file
    // itself, beside the serial.
    registration_number: text(/<registration-number>(\d+)<\/registration-number>/.exec(xml)?.[1]),
    filing_date: usptoDate(/<filing-date>(\d+)<\/filing-date>/.exec(head)?.[1]),
    registration_date: usptoDate(/<registration-date>(\d+)<\/registration-date>/.exec(head)?.[1]),
    abandonment_date: usptoDate(/<abandonment-date>(\d+)<\/abandonment-date>/.exec(head)?.[1]),
    mark_drawing_code: text(/<mark-drawing-code>([^<]*)<\/mark-drawing-code>/.exec(head)?.[1]),
    nice_classes: [...new Set(classes)].sort(),
    design_codes: [...new Set(codes)].sort(),
    supplemental_register: flag(head, "supplemental-register-in"),
    supplemental_register_amended: flag(head, "supplemental-register-amended-in"),
    principal_register_amended: flag(head, "principal-register-amended-in"),
    section_2f: flag(head, "section-2f-in"),
    section_2f_in_part: flag(head, "section-2f-in-part-in"),
  };
}

/**
 * Every recorded owner on one case file, in the order USPTO wrote them.
 *
 * OWNERSHIP HERE IS A CHAIN, NOT A FIELD. `party-type` walks it: 10 is the
 * original applicant, 11-19 are new owners before publication, 20 is the owner
 * at publication, 21-29 after it, 30 the original registrant, 40+ after
 * registration. So the CURRENT owner is the highest party type on a serial,
 * which is a `distinct on` and not a filter — `prop_mark_current_owners` is
 * where that definition lives, so no caller re-derives it.
 *
 * Every link is kept rather than only the last, because § Domain invariant 3
 * says deduplication never discards provenance, and because an assignment count
 * and an ownership conflict are both derived from the chain rather than
 * asserted.
 */
export function parseOwners(xml: string, serial: string): OwnerRow[] {
  const block = /<case-file-owners>([\s\S]*?)<\/case-file-owners>/.exec(xml)?.[1] ?? "";
  const rows: OwnerRow[] = [];
  const seen = new Set<string>();

  for (const [index, match] of [
    ...block.matchAll(/<case-file-owner>([\s\S]*?)<\/case-file-owner>/g),
  ].entries()) {
    const owner = match[1] ?? "";
    const partyType = text(/<party-type>([^<]*)<\/party-type>/.exec(owner)?.[1]) ?? "";
    /*
     * Both halves of the key can be absent, and the row is still a real owner.
     * Falling back to the element's own position keeps it storable rather than
     * dropping a name the register does record — and the fallback is stable
     * across runs, so a re-run upserts rather than duplicating.
     */
    const entry =
      text(/<entry-number>([^<]*)<\/entry-number>/.exec(owner)?.[1]) ?? `p${String(index)}`;
    const key = `${partyType}/${entry}`;
    // A malformed record repeating one key would otherwise fail the whole
    // batch on a primary-key conflict within a single request.
    if (seen.has(key)) continue;
    seen.add(key);

    rows.push({
      serial_number: serial,
      party_type: partyType,
      entry_number: entry,
      name: text(/<party-name>([^<]*)<\/party-name>/.exec(owner)?.[1]),
      legal_entity_type_code: text(
        /<legal-entity-type-code>([^<]*)<\/legal-entity-type-code>/.exec(owner)?.[1],
      ),
      city: text(/<city>([^<]*)<\/city>/.exec(owner)?.[1]),
      state: text(/<state>([^<]*)<\/state>/.exec(owner)?.[1]),
      country: text(/<country>([^<]*)<\/country>/.exec(owner)?.[1]),
    });
  }

  return rows;
}

/**
 * The statement categories worth storing, by the first two positions of the
 * six-character type code. USPTO's DTD defines the vocabulary; these are the
 * three that say something about descriptiveness.
 */
export const DESCRIPTIVENESS_STATEMENTS = ["D0", "D1", "TF"] as const;

/**
 * Every statement category USPTO's DTD defines, by the first two positions.
 *
 * Here so an asked-for category can be CHECKED rather than trusted. Without it
 * `STATEMENTS=banana` resolves to the category "BA", which matches nothing and
 * stores nothing — and an empty statements table does not read as "that setting
 * was a typo", it reads as "no mark in the register disclaims anything". That
 * is this codebase's recurring failure, arriving through a config value: a
 * request that never really ran, presented as a finding.
 *
 * THE DOCUMENTATION'S LIST IS INCOMPLETE, WHICH IS WHY THIS IS A WARNING AND
 * NOT A REFUSAL. USPTO's daily-XML DTD defines the codes above; the ANNUAL file
 * emits two it does not mention — `DS`, on 41,651 statements in partition 45,
 * and `TL` on 548. A whitelist alone would have rejected the very setting
 * needed to capture them. So the SHAPE is enforced (exactly two alphanumerics,
 * which "banana" fails) and an unrecognised-but-well-formed code is accepted
 * with a note, because the register has already proved it knows codes this list
 * does not.
 */
export const STATEMENT_CATEGORIES = [
  "A0",
  "AF",
  "B0",
  "CC",
  "CD",
  "CS",
  "CU",
  "D0",
  "D1",
  "DM",
  "DS",
  "FN",
  "GS",
  "IN",
  "LS",
  "MD",
  "MK",
  "N0",
  "NR",
  "OR",
  "PM",
  "TF",
  "TL",
  "TR",
] as const;

/**
 * Case-file statements, filtered to the categories asked for.
 *
 * A STATEMENT'S TEXT IS SPLIT ACROSS REPEATING ELEMENTS. `<text>` is
 * documented as a 40-position field occurring "zero or more times" — it is the
 * overflow of a fixed-width record, so one disclaimer arrives as several
 * elements that have to be joined back together. Taking the first would
 * truncate "No claim is made to the exclusive right to use ROBOTAXI apart from
 * the mark as shown" mid-sentence, and a half-quoted disclaimer is worse than
 * none: it reads as the register having said less than it did.
 *
 * `ordinal` is position among statements sharing a category, because a mark can
 * carry more than one disclaimer and the second would otherwise overwrite the
 * first on upsert.
 */
export function parseStatements(
  xml: string,
  serial: string,
  categories: readonly string[],
): StatementRow[] {
  const block = /<case-file-statements>([\s\S]*?)<\/case-file-statements>/.exec(xml)?.[1] ?? "";
  const rows: StatementRow[] = [];
  const counts = new Map<string, number>();

  for (const match of block.matchAll(/<case-file-statement>([\s\S]*?)<\/case-file-statement>/g)) {
    const statement = match[1] ?? "";
    const typeCode = text(/<type-code>([^<]*)<\/type-code>/.exec(statement)?.[1]);
    if (!typeCode) continue;

    // An empty list means every category — the runtime choice that lets one run
    // capture goods-and-services too without a second pass over 60 GB.
    const category = typeCode.slice(0, 2);
    if (categories.length > 0 && !categories.includes(category)) continue;

    const joined = [...statement.matchAll(/<text>([^<]*)<\/text>/g)]
      .map((part) => part[1] ?? "")
      .join("")
      .trim();

    const ordinal = counts.get(typeCode) ?? 0;
    counts.set(typeCode, ordinal + 1);

    rows.push({
      serial_number: serial,
      type_code: typeCode,
      ordinal,
      statement_text: joined ? decodeEntities(joined) : null,
    });
  }

  return rows;
}

/**
 * What statements a record actually contains, before any filter is applied.
 *
 * WHY A SURVEY AND NOT JUST A COUNT. The first run over partition 45 stored 919
 * statements across 155,000 marks and reported ZERO marks disclaiming a word.
 * Disclaimers are far commoner in trademark practice than section 2(f) claims,
 * so "919 statements, none of them disclaimers" is not a plausible property of
 * the register — it is a claim about the parser or about the file, and nothing
 * in the run could tell which.
 *
 * Three outcomes this separates, and they need different fixes:
 *
 *   no block at all      the annual product does not carry statements
 *   block, no type codes it carries them without the code the filter reads
 *   codes prop ignores   the filter is wrong about the vocabulary
 *
 * Deliberately independent of `parseStatements`: it re-finds the elements with
 * its own patterns and reports the RAW two-character prefixes, so a bug in the
 * filter cannot hide itself from the diagnostic meant to find it. The singular
 * element is counted separately from the plural wrapper in case the annual file
 * nests them differently from the daily one this DTD documents.
 */
export function surveyStatements(xml: string): {
  hasBlock: boolean;
  elements: number;
  entries: { category: string; text: string }[];
} {
  const block = /<case-file-statements>([\s\S]*?)<\/case-file-statements>/.exec(xml)?.[1];
  const elements = [...xml.matchAll(/<case-file-statement>/g)].length;

  /*
    THE TEXT COMES WITH THE CODE, because the code alone was not enough. The
    first survey established that partition 45 contains no `D0` and no `D1` —
    the two disclaimer codes USPTO's daily-XML documentation defines — and does
    contain 41,651 statements under `DS`, which that documentation does not
    mention at all. A code with no text beside it can only raise that question;
    a sample answers it.
  */
  const entries = [
    ...(block ?? "").matchAll(/<case-file-statement>([\s\S]*?)<\/case-file-statement>/g),
  ]
    .map((match) => {
      const statement = match[1] ?? "";
      const code = /<type-code>([^<]*)<\/type-code>/.exec(statement)?.[1]?.trim() ?? "";
      const text = [...statement.matchAll(/<text>([^<]*)<\/text>/g)]
        .map((part) => part[1] ?? "")
        .join("")
        .trim();
      return { category: code.slice(0, 2).toUpperCase(), text };
    })
    .filter((entry) => entry.category !== "");

  return { hasBlock: block !== undefined, elements, entries };
}

/**
 * The design-index row, or nothing when the mark carries no design codes.
 *
 * Kept so `prop_design_index` goes on being filled while `prop_marks` is
 * populated and verified — the logo search is the one flow where retrieval
 * quality decides whether an answer is possible at all, and pointing it at an
 * empty table would fail as "nothing resembles your logo", which is the worst
 * sentence this product could produce. It goes away at cutover.
 */
export function designRow(row: MarkRow): IndexRow | undefined {
  if (row.design_codes.length === 0) return undefined;
  return {
    serial_number: row.serial_number,
    word_mark: row.word_mark,
    owner_name: row.owner_name,
    status: row.status_code,
    nice_classes: row.nice_classes,
    codes: row.design_codes,
  };
}

const text = (value: string | undefined): string | null => {
  const trimmed = (value ?? "").trim();
  return trimmed ? decodeEntities(trimmed) : null;
};

/** The five XML predefined entities. The dataset uses no others. */
export function decodeEntities(value: string): string {
  return (
    value
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      // Ampersand LAST, or "&amp;lt;" would decode twice into "<".
      .replace(/&amp;/g, "&")
  );
}

/**
 * Streams one partition's records, splitting on the record delimiter.
 *
 * The tail of each chunk is carried forward: a record straddles a read boundary
 * roughly always, and dropping the remainder would silently lose one mark per
 * 64KB — a loss that looks exactly like the register not holding them.
 */
async function* records(zipPath: string): AsyncGenerator<string> {
  const unzip = spawn("unzip", ["-p", zipPath], { stdio: ["ignore", "pipe", "ignore"] });
  let carry = "";

  for await (const chunk of unzip.stdout) {
    carry += (chunk as Buffer).toString("utf8");
    let cut = carry.indexOf("</case-file>");
    while (cut !== -1) {
      yield carry.slice(0, cut);
      carry = carry.slice(cut + 12);
      cut = carry.indexOf("</case-file>");
    }
  }
}

/* ---------- the register's own file list ---------- */

interface BulkFile {
  fileName: string;
  fileSize: number;
  fileDownloadURI: string;
}

async function partitions(): Promise<BulkFile[]> {
  /*
   * A FAILURE HERE HAS TO NAME ITSELF, because it is the first request a run
   * makes and the one nobody is watching. Unwrapped, a network-level throw
   * surfaces as "The socket connection was closed unexpectedly" with no host,
   * no route and no hint — which is what a run started from a browser and
   * checked an hour later would have to be diagnosed from.
   *
   * The status split follows this repo's own probing convention: 401 means the
   * route exists and the key is wrong, so it is a credential problem and not a
   * broken endpoint.
   */
  const response = await fetch(`${ODP}/products/${PRODUCT}`, {
    headers: { "X-API-KEY": usptoKey, accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  }).catch((error: unknown) => {
    throw new Error(
      `could not reach ${ODP} — ${error instanceof Error ? error.message : "unknown"}. ` +
        `The host is api.uspto.gov over HTTPS; nothing else in this run needs it.`,
    );
  });

  if (response.status === 401) {
    // Never the key itself, and not even its length: an error line ends up in a
    // CI log, a screenshot and a paste.
    throw new Error(
      `product listing: HTTP 401 — the route exists, so USPTO_ODP_API_KEY is missing or wrong.`,
    );
  }
  if (!response.ok) throw new Error(`product listing: HTTP ${String(response.status)}`);

  const body = (await response.json()) as {
    bulkDataProductBag?: Array<{ productFileBag?: { fileDataBag?: BulkFile[] } }>;
  };
  const all = body.bulkDataProductBag?.[0]?.productFileBag?.fileDataBag ?? [];

  /*
   * The NEWEST annual edition only. The product carries more than one — a 2024
   * backfile sits beside the 2025 one — and ingesting both doubles the work to
   * upsert the same serials twice.
   */
  const editions = [...new Set(all.map((f) => /-(\d{8})-\d+\.zip$/.exec(f.fileName)?.[1] ?? ""))]
    .filter(Boolean)
    .sort();
  const newest = editions[editions.length - 1];

  return all
    .filter((f) => f.fileName.includes(`-${newest ?? ""}-`))
    .sort((a, b) => a.fileName.localeCompare(b.fileName));
}

/**
 * The annual edition a partition belongs to, from its own file name.
 *
 * Stamped onto every row so a stored mark says which snapshot it came from.
 * `prop_marks` holds the union of every run that ever touched it, exactly as
 * the design index does, so without this a table refreshed in parts would
 * report one date for records read months apart.
 */
export function editionOf(fileName: string): string {
  return /-(\d{8})-\d+\.zip$/.exec(fileName)?.[1] ?? "unknown";
}

/** Which partitions this run should touch. */
export function selectPartitions<T extends { fileName: string }>(
  all: readonly T[],
  options: { only?: string; from?: string; to?: string },
): T[] {
  const index = (name: string) => Number(/-(\d+)\.zip$/.exec(name)?.[1] ?? "0");

  if (options.only?.trim()) {
    const wanted = new Set(
      options.only
        .split(/[,\s]+/)
        .map((part) => Number(part.trim()))
        .filter((n) => Number.isFinite(n) && n > 0),
    );
    return all.filter((f) => wanted.has(index(f.fileName)));
  }

  const from = Number(options.from ?? "") || 1;
  const to = Number(options.to ?? "") || Number.MAX_SAFE_INTEGER;
  return all.filter((f) => index(f.fileName) >= from && index(f.fileName) <= to);
}

/* ---------- writing ---------- */

/**
 * What a dry run measures instead of writing.
 *
 * The scope had to ESTIMATE bytes-per-row by extrapolating from a table with
 * six columns to one with twenty, and the whole point of a first partition is
 * to replace that guess. This is the closest honest measurement available
 * without a database: the size of the JSON actually sent.
 *
 * IT IS NOT POSTGRES STORAGE, and the report says so. A row on disk carries
 * tuple headers and index entries and drops the key names JSON repeats on every
 * row, so the two numbers differ in both directions. What this does give is the
 * relative weight of the four tables and a real per-row payload, which is what
 * the extrapolation actually lacked.
 */
const payload = new Map<string, { rows: number; bytes: number }>();

async function upsert(table: string, rows: readonly unknown[]): Promise<void> {
  if (rows.length === 0) return;

  if (dryRun) {
    const seen = payload.get(table) ?? { rows: 0, bytes: 0 };
    seen.rows += rows.length;
    seen.bytes += JSON.stringify(rows).length;
    payload.set(table, seen);
    return;
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/${table}?on_conflict=serial_number`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "content-type": "application/json",
      // `merge-duplicates` makes this an upsert; `return=minimal` stops
      // Postgres shipping every inserted row back, which on a 2,000-row batch
      // is the difference between a fast run and a slow one.
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(rows),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    // Body, not just status: a constraint violation names the column, and that
    // is the whole diagnosis. No credential appears in a PostgREST error.
    throw new Error(
      `${table} upsert HTTP ${String(response.status)}: ${(await response.text()).slice(0, 300)}`,
    );
  }
}

/**
 * Which statement categories this run stores.
 *
 * A RUNTIME CHOICE, NOT A SCHEMA ONE, because the trade-off is a judgement
 * about what a deployment wants rather than a fact about the data. The default
 * is the three descriptiveness codes, which are a thin slice. `STATEMENTS=all`
 * takes every category including goods-and-services — the bulk of the
 * register's statements by volume, whose only consumer is an SEO corpus that
 * does not exist yet. Worth capturing in the same pass if that path is chosen,
 * and dead weight if it is not, and only the operator knows which.
 */
export function resolveStatements(
  value: string,
  warn: (message: string) => void = () => {},
): readonly string[] {
  const raw = value.trim().toLowerCase();
  if (raw === "all") return [];
  if (!raw) return DESCRIPTIVENESS_STATEMENTS;
  /*
   * EVERY ASKED-FOR CATEGORY IS CHECKED AGAINST THE DTD'S OWN VOCABULARY, and
   * an unrecognised one falls the whole setting back to the DEFAULT rather than
   * being dropped. Two failure modes to avoid, and they pull in opposite
   * directions: an empty list here means "store every category", so a typo must
   * not widen the run; and a silently-ignored category means "banana" stores
   * nothing at all, which surfaces later as a register in which nobody
   * disclaims anything. Falling back loudly is the only honest third option.
   */
  const asked = raw
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((part) => part.toUpperCase());

  /*
    SHAPE FIRST, VOCABULARY SECOND, and they get different treatment. A category
    is exactly two alphanumerics; "BANANA" is not one, and rejecting on shape is
    what stops a typo silently becoming the category "BA" and storing nothing.
    A well-formed code the list has not heard of is a different thing entirely —
    the annual file emits `DS` and `TL`, which USPTO's own daily-XML DTD never
    mentions, so refusing those would be trusting the documentation over the
    data. It is accepted, and said out loud.
  */
  const malformed = asked.filter((part) => !/^[A-Z0-9]{2}$/.test(part));
  if (asked.length === 0 || malformed.length > 0) {
    if (malformed.length > 0) {
      warn(
        `STATEMENTS: ${malformed.join(", ")} is not a statement category — they are two ` +
          `characters. Using the default (${DESCRIPTIVENESS_STATEMENTS.join(", ")}). ` +
          `Documented: ${STATEMENT_CATEGORIES.join(", ")}, or "all".`,
      );
    }
    return DESCRIPTIVENESS_STATEMENTS;
  }

  const undocumented = asked.filter(
    (part) => !STATEMENT_CATEGORIES.includes(part as (typeof STATEMENT_CATEGORIES)[number]),
  );
  if (undocumented.length > 0) {
    warn(
      `STATEMENTS: ${undocumented.join(", ")} is not in USPTO's documented list, and is being ` +
        `used anyway — the annual file emits codes the DTD does not name. Check the survey a ` +
        `dry run prints to see whether it appears at all.`,
    );
  }
  return asked;
}

const statementCategories = resolveStatements(env("STATEMENTS"), (message) => {
  console.error(message);
});

/** One record's worth of rows, across every table the run fills. */
interface Batch {
  marks: MarkRow[];
  owners: OwnerRow[];
  statements: StatementRow[];
}

const emptyBatch = (): Batch => ({ marks: [], owners: [], statements: [] });

/**
 * All four tables, from one parse.
 *
 * `prop_marks` takes every record; `prop_design_index` takes the fifth of them
 * that carry design codes, so the logo search keeps its index for as long as
 * the overlap lasts. Owners and statements come out of the same record, which
 * is the whole reason they are here rather than behind a second run over 60 GB.
 *
 * THE SPINE GOES FIRST, and the order is not arbitrary. If a later write fails
 * the batch throws and the partition is reported failed — and it is better for
 * the dependent tables to be the ones missing rows. Owners, statements and the
 * design index are all re-derivable from a re-run of a partition; a mark absent
 * from the spine is a hole nothing else can fill, and a hole reported as
 * coverage is the one thing these tables must never do.
 */
async function writeBatch(batch: Batch, edition: string): Promise<void> {
  if (batch.marks.length === 0) return;

  // Stamped per batch rather than defaulted in the database, so a row says
  // which snapshot it came from and not merely when a row happened to land.
  const at = new Date().toISOString();

  await upsert(
    "prop_marks",
    batch.marks.map((row) => ({ ...row, source_edition: edition, retrieved_at: at })),
  );
  await upsert(
    "prop_mark_owners",
    batch.owners.map((row) => ({ ...row, retrieved_at: at })),
  );
  await upsert(
    "prop_mark_statements",
    batch.statements.map((row) => ({ ...row, retrieved_at: at })),
  );

  const design = batch.marks.map(designRow).filter((row): row is IndexRow => row !== undefined);
  await upsert("prop_design_index", design);
}

/**
 * Records what the index now holds, per class, from the TABLE.
 *
 * Counted from the table rather than from this run's tally, because the index
 * is the union of every run that ever touched it — a partition-limited pass
 * would otherwise report a class holding twenty marks when it holds thousands.
 */
async function refreshCoverage(): Promise<void> {
  if (dryRun) return;

  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/prop_refresh_design_coverage`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "content-type": "application/json",
    },
    body: "{}",
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    console.error(`coverage refresh HTTP ${String(response.status)} — rows are in, counts are not`);
  }
}

/* ---------- the run ---------- */

async function download(file: BulkFile, to: string): Promise<void> {
  // `redirect: follow` is the default and is load-bearing: the ODP answers 302
  // to a storage host, and the unfollowed body is a 632-byte document that
  // `unzip` reports as a corrupt archive rather than as a bad request.
  const response = await fetch(file.fileDownloadURI, {
    headers: { "X-API-KEY": usptoKey },
    redirect: "follow",
    signal: AbortSignal.timeout(30 * 60_000),
  });
  if (!response.ok || !response.body) throw new Error(`download HTTP ${String(response.status)}`);

  // Streamed to disk rather than buffered: the largest partition is 290MB
  // compressed and holding one in memory beside the parse is how a run dies on
  // a small box.
  await pipeline(
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    createWriteStream(to),
  );
}

async function main(): Promise<number> {
  if (!usptoKey) {
    console.error("USPTO_ODP_API_KEY is not set. It opens the bulk product listing.");
    return 1;
  }
  if (!dryRun && (!supabaseUrl || !serviceRole)) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required unless DRY_RUN=1.");
    return 1;
  }

  await mkdir(WORK, { recursive: true });

  const chosen = selectPartitions(await partitions(), {
    only: env("PARTITIONS"),
    from: env("FROM"),
    to: env("TO"),
  });

  if (chosen.length === 0) {
    console.error("No partitions selected. Check PARTITIONS / FROM / TO.");
    return 1;
  }

  const gb = chosen.reduce((sum, f) => sum + f.fileSize, 0) / 1e9;
  console.log(
    `${chosen.length} partitions, ${gb.toFixed(2)} GB compressed${dryRun ? " (dry run)" : ""}\n`,
  );

  let seenAll = 0;
  let keptAll = 0;
  let classifiedAll = 0;
  let disclaimingAll = 0;
  let ownersAll = 0;
  // Dry-run diagnostics — see `surveyStatements`.
  let blocksSeen = 0;
  let elementsSeen = 0;
  const categoriesSeen = new Map<string, number>();
  const samplesSeen = new Map<string, string>();

  for (const [position, file] of chosen.entries()) {
    const local = `${WORK}/${file.fileName}`;
    const label = `[${String(position + 1)}/${String(chosen.length)}] ${file.fileName}`;

    try {
      await download(file, local);
      const size = (await stat(local)).size;
      if (size < 1_000_000) throw new Error(`suspiciously small (${String(size)} bytes)`);

      let seen = 0;
      let kept = 0;
      let classified = 0;
      let disclaiming = 0;
      let owners = 0;
      let batch = emptyBatch();
      const edition = editionOf(file.fileName);

      for await (const xml of records(local)) {
        seen += 1;
        const row = parseCaseFile(xml);
        // Only a record with no serial number gets here now. It cannot be
        // keyed, so it cannot be stored, and it is counted by omission.
        if (!row) continue;

        const ownerRows = parseOwners(xml, row.serial_number);
        const statementRows = parseStatements(xml, row.serial_number, statementCategories);

        batch.marks.push(row);
        batch.owners.push(...ownerRows);
        batch.statements.push(...statementRows);

        kept += 1;
        owners += ownerRows.length;
        if (row.design_codes.length > 0) classified += 1;
        if (statementRows.some((s) => s.type_code.startsWith("D"))) disclaiming += 1;

        // Only on a dry run: this is a diagnostic, and the write path should
        // not pay for a second scan of every record to produce it.
        if (dryRun) {
          const survey = surveyStatements(xml);
          if (survey.hasBlock) blocksSeen += 1;
          elementsSeen += survey.elements;
          for (const entry of survey.entries) {
            categoriesSeen.set(entry.category, (categoriesSeen.get(entry.category) ?? 0) + 1);
            // The FIRST non-empty text per category, kept once. A sample is what
            // turns an undocumented code into a known one.
            if (entry.text && !samplesSeen.has(entry.category)) {
              samplesSeen.set(entry.category, entry.text);
            }
          }
        }

        if (batch.marks.length >= BATCH) {
          await writeBatch(batch, edition);
          batch = emptyBatch();
        }
      }
      await writeBatch(batch, edition);

      seenAll += seen;
      keptAll += kept;
      classifiedAll += classified;
      disclaimingAll += disclaiming;
      ownersAll += owners;
      /*
       * FIVE NUMBERS, BECAUSE THEY ANSWER FIVE DIFFERENT QUESTIONS and a single
       * one hides four of them: how many records the partition held, how many
       * were storable, how many owner links came with them, what share carried
       * design codes, and what share disclaims a word.
       *
       * The last two are properties of the REGISTER rather than of this parse —
       * about one mark in five carries design codes — so a run reports them
       * instead of treating the remainder as a failure. The disclaimer share is
       * the figure the scope could not estimate and a run is meant to settle.
       */
      const share = kept > 0 ? ((classified / kept) * 100).toFixed(1) : "0.0";
      const dShare = kept > 0 ? ((disclaiming / kept) * 100).toFixed(1) : "0.0";
      console.log(
        `${label}  ${String(seen)} records, ${String(kept)} stored, ` +
          `${String(owners)} owner links, ${String(classified)} design-classified (${share}%), ` +
          `${String(disclaiming)} disclaiming (${dShare}%)`,
      );
    } catch (error) {
      // Named and skipped, never silent. A partition that did not load is a
      // hole in the index, and a hole reported as coverage is the one thing
      // this index must never do.
      console.error(`${label}  FAILED — ${error instanceof Error ? error.message : "unknown"}`);
    } finally {
      // One partition on disk at a time. The set is 12 GB compressed and far
      // more than any sandbox holds unpacked.
      await rm(local, { force: true });
    }
  }

  await refreshCoverage();

  const share = keptAll > 0 ? ((classifiedAll / keptAll) * 100).toFixed(1) : "0.0";
  const dShare = keptAll > 0 ? ((disclaimingAll / keptAll) * 100).toFixed(1) : "0.0";
  console.log(
    `\n${String(seenAll)} records read, ${String(keptAll)} stored, ` +
      `${String(ownersAll)} owner links\n` +
      `${String(classifiedAll)} design-classified (${share}%), ` +
      `${String(disclaimingAll)} disclaiming a word (${dShare}%)\n` +
      `statements kept: ${statementCategories.length > 0 ? statementCategories.join(", ") : "every category"}`,
  );

  if (dryRun) {
    /*
     * WHAT THE FILE ACTUALLY CONTAINS, reported before any conclusion rests on
     * it. `919 statements and no disclaimers` was not a finding about the
     * register, it was an unanswered question about the parser — and printing
     * a count without the vocabulary behind it is how that stayed unanswered.
     */
    console.log(
      `\nStatements in the source: ${String(blocksSeen)} records carried a ` +
        `<case-file-statements> block, ${String(elementsSeen)} <case-file-statement> elements ` +
        `in total.`,
    );
    if (categoriesSeen.size === 0) {
      console.log(
        "  NO <type-code> elements at all. Either this product omits statements, or it " +
          "writes them without the code the filter reads.",
      );
    } else {
      const ranked = [...categoriesSeen].sort((a, b) => b[1] - a[1]);
      console.log("  Categories present, commonest first, with the first text seen:");
      for (const [category, count] of ranked) {
        const kept = statementCategories.length === 0 || statementCategories.includes(category);
        const known = STATEMENT_CATEGORIES.includes(
          category as (typeof STATEMENT_CATEGORIES)[number],
        );
        const sample = (samplesSeen.get(category) ?? "").replace(/\s+/g, " ").slice(0, 96);
        console.log(
          `    ${category}  ${String(count).padStart(8)}  ${(kept ? "stored" : "not stored").padEnd(10)}` +
            `${known ? "" : "UNDOCUMENTED  "}${sample}`,
        );
      }
    }
  }

  if (dryRun && payload.size > 0) {
    console.log("\nPayload per table (JSON bytes on the wire, NOT Postgres storage):");
    for (const [table, { rows, bytes }] of payload) {
      const per = rows > 0 ? Math.round(bytes / rows) : 0;
      console.log(
        `  ${table.padEnd(22)} ${String(rows).padStart(9)} rows  ${String(per).padStart(5)} B/row  ` +
          `${(bytes / 1e6).toFixed(1)} MB`,
      );
    }
    /*
     * The figure the scope could not compute. 12,691,941 is USPTO's own count
     * of case files, so a per-row payload from a real partition extrapolates to
     * a real order of magnitude — which is all anyone needs before deciding
     * whether to size compute up.
     */
    const marks = payload.get("prop_marks");
    if (marks && marks.rows > 0) {
      const full = ((marks.bytes / marks.rows) * 12_691_941) / 1e9;
      console.log(
        `\n  Extrapolated across USPTO's 12,691,941 case files: ~${full.toFixed(1)} GB of ` +
          `prop_marks payload.\n  Compare 273 B/row measured on prop_design_index, which is ` +
          `stored size including its index.`,
      );
    }
  }

  return 0;
}

if (import.meta.main) {
  process.exit(
    await main().catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }),
  );
}
