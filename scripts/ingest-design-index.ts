/**
 * Populates `prop_design_index` — prop's own design-code index of the register.
 *
 * WHY prop NEEDS ITS OWN INDEX. No public source can be QUERIED by design code.
 * Markbase returns a mark's `design_search_codes` but takes no parameter to
 * search by one; USPTO's TMSearch sits behind a bot challenge prop will not
 * work around. So the question a logo search actually asks — "which registered
 * marks are classified as beavers?" — cannot be asked of any API. It can be
 * asked of a table.
 *
 * HOW TO RUN IT.
 *
 *     SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     MARKBASE_API_KEY=... \
 *     bun run scripts/ingest-design-index.ts
 *
 * Optional: `CLASSES=009,035,043` for specific Nice classes (default: all 45),
 * `PAGES=100` for the per-class ceiling, `QUOTA_RESERVE=40` for how many index
 * requests to leave for the live app, `DRY_RUN=1` to plan without writing.
 *
 * BREADTH BEATS DEPTH HERE, which is why the budget is spread across classes
 * rather than spent class by class. A logo search with no class filter queries
 * every indexed class, so each class added widens the pool that every search
 * draws on — while a 40th page of class 001 only deepens one.
 *
 * THE SERVICE ROLE KEY IS REQUIRED AND MUST STAY HERE. `prop_design_index` has
 * no write policy for any user role, deliberately: these rows are presented as
 * the register, and a signed-in user who could insert into them could put
 * anything there. The service role bypasses RLS, which is why this script is
 * run by an operator and never from the app.
 *
 * SAFE TO RE-RUN. Every write is an upsert keyed on the serial number, so a
 * second pass refreshes rows rather than duplicating them, and an interrupted
 * run simply resumes.
 *
 * WHAT THE OPEN TIER ACTUALLY ALLOWS, measured against the live API rather than
 * assumed — every figure here changed the design of this script:
 *
 *   - `limit` is clamped to 10 however large a value is sent. The response
 *     echoes `limit: 10`, so a request buys ten records and no more.
 *   - Paging stops at page 100. Page 101 answers with an empty set, so one
 *     class is reachable to 1,000 marks and no further.
 *   - 30 requests a minute, 1,000 a month, reported on `x-ratelimit-*` and
 *     `x-quota-*`. Both are read here rather than guessed at.
 *   - About a fifth of marks carry any design classification, so roughly four
 *     of every five requests buy nothing this index can store. There is no
 *     server-side filter for design marks: `mark_drawing_code`, `drawing_code`,
 *     `has_design` and `design_only` are all accepted and SILENTLY IGNORED —
 *     each returns the identical unfiltered page, which is worse than a
 *     rejection because it looks like it worked.
 *
 * Together those put a keyed plan far ahead of any change to this script: 100
 * rows a page is ten times the coverage per request.
 */
export {};

import { createClient } from "@supabase/supabase-js";

import { resolveTrademarkStatusCode } from "../src/services/live/tm-status-codes";

const url = process.env["SUPABASE_URL"]?.trim();
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
if (!url || !serviceKey) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}

const db = createClient(url, serviceKey, { auth: { persistSession: false } });

const CLASSES = (process.env["CLASSES"] ?? "")
  .split(",")
  .map((c) => c.trim())
  .filter(Boolean);
const ALL_CLASSES = Array.from({ length: 45 }, (_, i) => String(i + 1).padStart(3, "0"));
const classes = CLASSES.length > 0 ? CLASSES : ALL_CLASSES;

/** Paging stops at page 100 — measured, not assumed. Beyond it is an empty set. */
const MAX_PAGE = 100;
const PAGES = Math.min(Number(process.env["PAGES"] ?? MAX_PAGE), MAX_PAGE);

/**
 * Index requests left for the running app when this finishes.
 *
 * Ingestion and the live product draw on the SAME monthly allowance, so a run
 * that spends the last request leaves every trademark search on the deployed
 * site failing until the month rolls over. Backfilling an index is never worth
 * taking the product down for.
 */
const QUOTA_RESERVE = Number(process.env["QUOTA_RESERVE"] ?? 40);

/** 30 requests a minute, so a shade over two seconds between them. */
const MIN_INTERVAL_MS = Number(process.env["MIN_INTERVAL_MS"] ?? 2_100);

const DRY_RUN = process.env["DRY_RUN"] === "1";

interface Row {
  serial_number?: string | null;
  word_mark?: string | null;
  owner_name?: string | null;
  status_code?: string | null;
  international_codes?: string[] | null;
  design_search_codes?: string[] | null;
}

/**
 * A page either arrived or it did not, and the difference is load-bearing.
 *
 * The old shape returned `Row[]` and used `[]` for both "this class has no more
 * records" and "the request failed" — so a quota wall mid-run looked exactly
 * like the end of a result set, and the class was then recorded as holding
 * nothing. See `writeCoverage` for why that was the worst possible place to
 * lose the distinction.
 */
type PageResult =
  { ok: true; hits: Row[] } | { ok: false; reason: "quota" | "rate" | "unreachable" };

let quotaRemaining: number | undefined;
let lastRequestAt = 0;
let requestsSpent = 0;

/** Paces requests under the per-minute limit rather than discovering it by 429. */
async function pace(): Promise<void> {
  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
}

async function page(classCode: string, pageNumber: number): Promise<PageResult> {
  const target = new URL("/search", "https://api.markbase.co");
  target.searchParams.set("international_code", classCode);
  target.searchParams.set("page", String(pageNumber));
  target.searchParams.set("limit", "100");

  const key = process.env["MARKBASE_API_KEY"]?.trim();

  /*
   * THE INDEX INTERMITTENTLY ANSWERS 200 WITH AN EMPTY hits ARRAY under load,
   * and that is indistinguishable from the end of a result set. Believing the
   * first empty page truncated an earlier capture to a quarter of its size,
   * silently. Asking again a few times settles it.
   */
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pace();
    const response = await fetch(target, {
      headers: key ? { "x-api-key": key } : {},
      signal: AbortSignal.timeout(30_000),
    }).catch(() => undefined);
    requestsSpent += 1;

    const remaining = Number(response?.headers.get("x-quota-remaining"));
    if (Number.isFinite(remaining)) quotaRemaining = remaining;

    if (response?.status === 429) {
      // Distinguished from a monthly exhaustion: one is worth waiting out, the
      // other ends the run.
      if (quotaRemaining !== undefined && quotaRemaining <= 0) {
        return { ok: false, reason: "quota" };
      }
      await new Promise((resolve) => setTimeout(resolve, 5_000 * (attempt + 1)));
      continue;
    }

    if (response?.ok) {
      const body = (await response.json().catch(() => undefined)) as { hits?: Row[] } | undefined;
      const hits = body?.hits ?? [];
      if (hits.length > 0) return { ok: true, hits };
      // An empty page from a healthy response, confirmed by the retries above,
      // is a real end-of-results.
      if (attempt === 3) return { ok: true, hits: [] };
    }

    await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
  }

  return { ok: false, reason: "unreachable" };
}

const sixDigit = (codes: string[] | null | undefined): string[] => [
  ...new Set(
    (codes ?? []).map((code) => (code ?? "").replace(/\D/g, "")).filter((c) => c.length === 6),
  ),
];

/**
 * Records what a class search actually covered.
 *
 * ONLY CALLED FOR A CLASS THAT WAS GENUINELY SEARCHED. A coverage row is what
 * the product prints under an empty result — "Searched 0 design-classified
 * marks in class 012" — so writing one for a class the quota cut short would
 * turn a request that never ran into a stated finding about the register. That
 * is the not-checked rule, in the one place where breaking it does the most
 * damage: a confident empty answer to "is my logo too close to something?"
 *
 * A class with no row at all is correctly absent from the denominator instead.
 */
async function writeCoverage(classCode: string, seen: number): Promise<void> {
  if (DRY_RUN) return;

  /*
   * `classified` is COUNTED FROM THE TABLE, not from this sweep.
   *
   * The index is the union of every run that ever touched it, so a sweep's own
   * tally is only the part this run happened to see. Writing that would have a
   * shallow re-run report a class as holding twenty marks when the table holds
   * two hundred — understating real coverage, which sends the reader the same
   * wrong way as overstating it.
   */
  const { count } = await db
    .from("prop_design_index")
    .select("serial_number", { count: "exact", head: true })
    .overlaps("nice_classes", [classCode]);

  /*
   * `marks` is a sweep statistic with no table to count, so it takes the
   * high-water mark instead. Nothing here deletes rows, so a later shallower
   * pass has not un-searched what an earlier deeper one covered.
   */
  const { data: existing } = await db
    .from("prop_design_index_coverage")
    .select("marks")
    .eq("nice_class", classCode)
    .maybeSingle();

  const { error } = await db.from("prop_design_index_coverage").upsert(
    {
      nice_class: classCode,
      marks: Math.max(seen, (existing as { marks?: number } | null)?.marks ?? 0),
      classified: count ?? 0,
      refreshed_at: new Date().toISOString(),
    },
    { onConflict: "nice_class" },
  );
  if (error) console.error(`  class ${classCode}: coverage write failed — ${error.message}`);
}

/* ---------- plan the run against the real remaining budget ---------- */

const probe = await page(classes[0] ?? "001", 1);
if (!probe.ok) {
  console.error(`Could not reach the index (${probe.reason}). Nothing was written.`);
  process.exit(1);
}

const budget = Math.max(0, (quotaRemaining ?? 0) - QUOTA_RESERVE);
/*
 * Spread, not first-come. Spending the budget class by class would exhaust it
 * on the low-numbered classes and never reach the rest — and the run would look
 * complete, because the classes it never touched would simply report nothing.
 */
const pagesPerClass = Math.max(1, Math.min(PAGES, Math.floor(budget / classes.length)));

console.error(
  `Quota: ${quotaRemaining ?? "unknown"} left, holding ${QUOTA_RESERVE} back for the app.\n` +
    `Plan: ${classes.length} classes x up to ${pagesPerClass} pages ` +
    `(~${classes.length * pagesPerClass} requests, ~${Math.round((classes.length * pagesPerClass * MIN_INTERVAL_MS) / 60_000)} min).` +
    (DRY_RUN ? "\nDRY_RUN — nothing will be written." : ""),
);

if (budget <= 0) {
  console.error("\nNo budget left this month. Nothing was written, and no coverage was claimed.");
  process.exit(1);
}

/* ---------- ingest ---------- */

let totalWritten = 0;
const reached: string[] = [];
const notReached: string[] = [];
let stopped: "quota" | undefined;

for (const classCode of classes) {
  if (stopped) {
    notReached.push(classCode);
    continue;
  }
  if ((quotaRemaining ?? Infinity) <= QUOTA_RESERVE) {
    stopped = "quota";
    notReached.push(classCode);
    continue;
  }

  const rows = new Map<string, Record<string, unknown>>();
  let seen = 0;
  let pageSize = 0;
  let searched = false;

  for (let p = 1; p <= pagesPerClass; p += 1) {
    const result = await page(classCode, p);

    if (!result.ok) {
      if (result.reason === "quota") stopped = "quota";
      // Whatever this class managed before the failure is still real, and is
      // recorded below — but only if at least one page actually arrived.
      break;
    }

    searched = true;
    const hits = result.hits;
    // Learned from the first page that ARRIVES: recording a blip's zero as the
    // page size makes every later full page read as unexpectedly long.
    if (pageSize === 0) pageSize = hits.length;
    if (hits.length === 0) break;

    for (const hit of hits) {
      const serial = hit.serial_number?.trim();
      if (!serial) continue;
      seen += 1;

      const codes = sixDigit(hit.design_search_codes);
      // Only marks with a design classification are stored. A standard-character
      // mark can never match a design code, so a row for one is dead weight in
      // an index whose entire purpose is design-code lookup.
      if (codes.length === 0) continue;

      rows.set(serial, {
        serial_number: serial,
        word_mark: hit.word_mark?.trim() || null,
        owner_name: hit.owner_name?.trim() || null,
        status: resolveTrademarkStatusCode(hit.status_code?.trim()).status,
        nice_classes: [...new Set((hit.international_codes ?? []).filter(Boolean))],
        codes,
        indexed_at: new Date().toISOString(),
      });
    }

    if (hits.length < pageSize) break;
  }

  if (!searched) {
    // Not one page arrived, so nothing is known about this class. Saying so is
    // the whole point — a coverage row here would claim otherwise.
    notReached.push(classCode);
    console.error(`  class ${classCode}: not reached`);
    continue;
  }

  const batch = [...rows.values()];
  if (batch.length > 0 && !DRY_RUN) {
    // Chunked: a single enormous upsert is one failure away from losing a whole
    // class's work, and PostgREST has its own body limits.
    for (let i = 0; i < batch.length; i += 500) {
      const slice = batch.slice(i, i + 500);
      const { error } = await db
        .from("prop_design_index")
        .upsert(slice, { onConflict: "serial_number" });
      if (error) {
        console.error(`  class ${classCode}: upsert failed — ${error.message}`);
        break;
      }
      totalWritten += slice.length;
    }
  }

  await writeCoverage(classCode, seen);
  reached.push(classCode);
  console.error(
    `  class ${classCode}: saw ${seen}, indexed ${batch.length} ` +
      `(total ${totalWritten}, quota ${quotaRemaining ?? "?"})`,
  );
}

/*
 * The run states what it did NOT cover, every time. A backfill that stopped
 * two-thirds of the way through and said only "Done" is the report that gets
 * mistaken for a complete index.
 */
console.error(
  `\nDone. ${totalWritten} design-classified marks written across ${reached.length} classes ` +
    `in ${requestsSpent} requests. Quota left: ${quotaRemaining ?? "unknown"}.`,
);
if (notReached.length > 0) {
  console.error(
    `NOT reached (${notReached.length}): ${notReached.join(", ")}\n` +
      (stopped === "quota"
        ? "The monthly index allowance ran out. No coverage was claimed for these — they are absent from the index rather than recorded as empty. Re-run after the quota resets, or set MARKBASE_API_KEY for a keyed plan."
        : "These could not be retrieved. No coverage was claimed for them."),
  );
}
