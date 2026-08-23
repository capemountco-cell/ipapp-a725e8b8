/**
 * Fills `prop_marks` and `prop_design_index` from USPTO's own bulk data.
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
  const response = await fetch(`${ODP}/products/${PRODUCT}`, {
    headers: { "X-API-KEY": usptoKey, accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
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

async function upsert(table: string, rows: readonly unknown[]): Promise<void> {
  if (dryRun || rows.length === 0) return;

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
 * Both tables, from one parse.
 *
 * `prop_marks` takes every record; `prop_design_index` takes the fifth of them
 * that carry design codes, so the logo search keeps its index for as long as
 * the overlap lasts. Two requests per batch rather than one is the price of not
 * having a window where that search retrieves from neither table.
 *
 * The spine goes FIRST. If the second write fails the batch throws and the
 * partition is reported as failed, and it is better for the design index to be
 * the one missing rows: it is re-derivable from the spine, and the spine is not
 * re-derivable from it.
 */
async function writeBatch(marks: MarkRow[], edition: string): Promise<void> {
  if (marks.length === 0) return;

  await upsert(
    "prop_marks",
    // Stamped per batch rather than defaulted in the database, so a row says
    // which snapshot it came from and not merely when a row happened to land.
    marks.map((row) => ({
      ...row,
      source_edition: edition,
      retrieved_at: new Date().toISOString(),
    })),
  );

  const design = marks.map(designRow).filter((row): row is IndexRow => row !== undefined);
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
      let batch: MarkRow[] = [];
      const edition = editionOf(file.fileName);

      for await (const xml of records(local)) {
        seen += 1;
        const row = parseCaseFile(xml);
        // Only a record with no serial number gets here now. It cannot be
        // keyed, so it cannot be stored, and it is counted by omission.
        if (!row) continue;

        batch.push(row);
        kept += 1;
        if (row.design_codes.length > 0) classified += 1;
        if (batch.length >= BATCH) {
          await writeBatch(batch, edition);
          batch = [];
        }
      }
      await writeBatch(batch, edition);

      seenAll += seen;
      keptAll += kept;
      classifiedAll += classified;
      /*
       * Three numbers, because they answer three different questions and a
       * single one hides two of them: how many records the partition held, how
       * many were storable, and what share carried design codes. That last is a
       * property of the REGISTER — about one mark in five — so a run reports it
       * rather than treating the other four fifths as a parse failure.
       */
      const share = kept > 0 ? ((classified / kept) * 100).toFixed(1) : "0.0";
      console.log(
        `${label}  ${String(seen)} records, ${String(kept)} stored, ` +
          `${String(classified)} design-classified (${share}%)`,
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
  console.log(
    `\n${String(seenAll)} records read, ${String(keptAll)} stored, ` +
      `${String(classifiedAll)} design-classified (${share}%)`,
  );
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
