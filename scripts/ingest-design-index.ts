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
 * Optional: `CLASSES=009,035,043` to ingest specific Nice classes, `PAGES=40`
 * to go deeper per class. With no key the open tier returns 10 rows a page
 * against a 1,000-request month, so a keyed plan is what makes a real index
 * practical — 100 rows a page is ten times the coverage per request.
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
const PAGES = Number(process.env["PAGES"] ?? 40);

interface Row {
  serial_number?: string | null;
  word_mark?: string | null;
  owner_name?: string | null;
  status_code?: string | null;
  international_codes?: string[] | null;
  design_search_codes?: string[] | null;
}

async function page(classCode: string, pageNumber: number): Promise<Row[]> {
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
    const response = await fetch(target, {
      headers: key ? { "x-api-key": key } : {},
      signal: AbortSignal.timeout(30_000),
    }).catch(() => undefined);

    if (response?.ok) {
      const body = (await response.json().catch(() => undefined)) as { hits?: Row[] } | undefined;
      const hits = body?.hits ?? [];
      if (hits.length > 0) return hits;
    }
    await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
  }
  return [];
}

const sixDigit = (codes: string[] | null | undefined): string[] => [
  ...new Set(
    (codes ?? []).map((code) => (code ?? "").replace(/\D/g, "")).filter((c) => c.length === 6),
  ),
];

let totalWritten = 0;

for (const classCode of classes) {
  const rows = new Map<string, Record<string, unknown>>();
  let seen = 0;
  let pageSize = 0;

  for (let p = 1; p <= PAGES; p += 1) {
    const hits = await page(classCode, p);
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

  const batch = [...rows.values()];
  if (batch.length > 0) {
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

  await db.from("prop_design_index_coverage").upsert(
    {
      nice_class: classCode,
      marks: seen,
      classified: batch.length,
      refreshed_at: new Date().toISOString(),
    },
    { onConflict: "nice_class" },
  );

  console.error(
    `  class ${classCode}: saw ${seen}, indexed ${batch.length} (total ${totalWritten})`,
  );
}

console.error(`\nDone. ${totalWritten} design-classified marks written.`);
