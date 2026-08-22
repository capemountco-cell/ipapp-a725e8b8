/**
 * Fills `prop_design_index` from USPTO's own bulk data.
 *
 * WHY THIS REPLACES THE MARKBASE INGEST. The design index is the retrieval half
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
 * uses it and why nothing else may. `prop_design_index` has a read policy and
 * NO write policy by design: a visitor who could insert here could put anything
 * into what the product presents as the register.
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
 * Pulls design-classified marks out of one case-file element's raw XML.
 *
 * Deliberately a string scan over ONE record rather than a DOM parse of the
 * file: the file does not fit in memory, and a record does. The caller splits
 * the stream on `</case-file>`, which the format guarantees is unique per
 * record — there is no nesting of case files.
 */
export function parseCaseFile(xml: string): IndexRow | undefined {
  const codes = [...xml.matchAll(/<code>([^<]+)<\/code>/g)]
    .map((m) => (m[1] ?? "").trim())
    .filter((code) => /^\d{6}$/.test(code));
  // No design classification is the ordinary case and not a failure. The
  // caller counts these so a run can report the ratio it actually saw.
  if (codes.length === 0) return undefined;

  const serial = /<serial-number>(\d+)<\/serial-number>/.exec(xml)?.[1];
  if (!serial) return undefined;

  const classes = [...xml.matchAll(/<international-code>(\d{3})<\/international-code>/g)].map(
    (m) => m[1] ?? "",
  );

  return {
    serial_number: serial,
    word_mark: text(/<mark-identification>([^<]*)<\/mark-identification>/.exec(xml)?.[1]),
    // The FIRST recorded owner. The chain of title is a different question and
    // this table answers "what does this mark look like", not "who owns it".
    owner_name: text(/<party-name>([^<]*)<\/party-name>/.exec(xml)?.[1]),
    status: text(/<status-code>(\d+)<\/status-code>/.exec(xml)?.[1]),
    nice_classes: [...new Set(classes)].sort(),
    codes: [...new Set(codes)].sort(),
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

async function upsert(rows: IndexRow[]): Promise<void> {
  if (dryRun || rows.length === 0) return;

  const response = await fetch(
    `${supabaseUrl}/rest/v1/prop_design_index?on_conflict=serial_number`,
    {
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
    },
  );

  if (!response.ok) {
    // Body, not just status: a constraint violation names the column, and that
    // is the whole diagnosis. No credential appears in a PostgREST error.
    throw new Error(
      `upsert HTTP ${String(response.status)}: ${(await response.text()).slice(0, 300)}`,
    );
  }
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

  for (const [position, file] of chosen.entries()) {
    const local = `${WORK}/${file.fileName}`;
    const label = `[${String(position + 1)}/${String(chosen.length)}] ${file.fileName}`;

    try {
      await download(file, local);
      const size = (await stat(local)).size;
      if (size < 1_000_000) throw new Error(`suspiciously small (${String(size)} bytes)`);

      let seen = 0;
      let kept = 0;
      let batch: IndexRow[] = [];

      for await (const xml of records(local)) {
        seen += 1;
        const row = parseCaseFile(xml);
        if (!row) continue;

        batch.push(row);
        kept += 1;
        if (batch.length >= BATCH) {
          await upsert(batch);
          batch = [];
        }
      }
      await upsert(batch);

      seenAll += seen;
      keptAll += kept;
      const share = seen > 0 ? ((kept / seen) * 100).toFixed(1) : "0.0";
      console.log(`${label}  ${String(seen)} marks, ${String(kept)} design-classified (${share}%)`);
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

  const share = seenAll > 0 ? ((keptAll / seenAll) * 100).toFixed(1) : "0.0";
  console.log(`\n${String(seenAll)} marks read, ${String(keptAll)} design-classified (${share}%)`);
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
