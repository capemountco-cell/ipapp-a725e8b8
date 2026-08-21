/**
 * Regenerates `src/services/live/design-code-frequency.ts`.
 *
 * WHY THIS EXISTS. Ranking marks by shared design codes puts a lion beside a
 * raspberry, because both are drawn inside a border and border codes outnumber
 * the one code that says "animal". Discounting a code by how common it is fixes
 * that — but only if "common" is measured. Measured across ONE query's pool of
 * thirty classified marks it is noise; measured across thousands it is a fact
 * about the taxonomy.
 *
 * WHAT IT WRITES. Counts, and nothing else: how many sampled marks carry each
 * six-digit code and each two-digit category. No serial numbers, no owners, no
 * mark text — the output is a frequency table, not a copy of the register.
 *
 * HOW TO RUN IT.
 *
 *     bun run scripts/capture-design-frequency.ts > src/services/live/design-code-frequency.ts
 *
 * It walks every Nice class, so it makes a few thousand requests and takes
 * roughly an hour on the open tier. Do it deliberately — when the sample looks
 * stale, not as part of a build. `MARKBASE_API_KEY` makes it much faster by
 * lifting the page size from 10 to 100.
 */
// A module, so top-level `await` is legal. Nothing imports this script.
export {};

const API = "https://api.markbase.co";

interface Row {
  serial_number?: string | null;
  design_search_codes?: string[] | null;
}

interface SearchResponse {
  hits?: Row[];
}

const PAGES = Number(process.env["PAGES"] ?? 60);
const CLASSES = Array.from({ length: 45 }, (_, i) => String(i + 1).padStart(3, "0"));

async function search(classCode: string, page: number): Promise<Row[]> {
  const url = new URL("/search", API);
  url.searchParams.set("international_code", classCode);
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", "100");

  const key = process.env["MARKBASE_API_KEY"] ?? "";
  const response = await fetch(url, {
    headers: key ? { "x-api-key": key } : {},
    signal: AbortSignal.timeout(30_000),
  }).catch(() => undefined);

  if (!response?.ok) return [];
  const body = (await response.json().catch(() => undefined)) as SearchResponse | undefined;
  return body?.hits ?? [];
}

const bySection = new Map<string, number>();
const byCategory = new Map<string, number>();
const seen = new Set<string>();
let marks = 0;
let classified = 0;

for (const classCode of CLASSES) {
  for (let page = 1; page <= PAGES; page += 1) {
    /*
     * THE INDEX INTERMITTENTLY ANSWERS 200 WITH AN EMPTY `hits` ARRAY. Treating
     * the first empty page as the end of the class truncated an earlier capture
     * to a quarter of its intended size — silently, because an empty page is
     * also exactly what the end of a result set looks like. Re-asking a few
     * times costs one extra request per class and settles it.
     */
    let hits: Row[] = [];
    for (let attempt = 0; attempt < 4 && hits.length === 0; attempt += 1) {
      hits = await search(classCode, page);
    }
    if (hits.length === 0) break;

    for (const row of hits) {
      // A mark registered in three classes is ONE mark. Counting it per class
      // would overstate exactly the multi-class marks.
      const serial = row.serial_number?.trim();
      if (!serial || seen.has(serial)) continue;
      seen.add(serial);
      marks += 1;

      const codes = (row.design_search_codes ?? [])
        .map((code) => (code ?? "").replace(/\D/g, ""))
        .filter((code) => code.length === 6);
      if (codes.length === 0) continue;
      classified += 1;

      // Once per mark at each tier, so one mark classified under six sections
      // of a category cannot inflate that category on its own.
      for (const code of new Set(codes)) bySection.set(code, (bySection.get(code) ?? 0) + 1);
      for (const category of new Set(codes.map((code) => code.slice(0, 2)))) {
        byCategory.set(category, (byCategory.get(category) ?? 0) + 1);
      }
    }
  }
  console.error(`  class ${classCode}  marks=${marks} classified=${classified}`);
}

const entries = (map: Map<string, number>) =>
  [...map]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, count]) => `  ["${code}", ${count}],`)
    .join("\n");

const captured = new Date().toISOString().slice(0, 10);

process.stdout.write(`/**
 * How common each USPTO design code is, measured across the register.
 *
 * GENERATED — do not edit by hand. Regenerate with:
 *
 *     bun run scripts/capture-design-frequency.ts > src/services/live/design-code-frequency.ts
 *
 * Sampled ${marks.toLocaleString("en-US")} marks across all 45 Nice classes on ${captured};
 * ${classified.toLocaleString("en-US")} of them carried a design classification. The rest are
 * standard-character marks, which carry none — that ratio is itself the reason
 * a per-query pool of a few hundred rows yields too few classified marks to
 * measure commonness from.
 *
 * WHAT THIS IS FOR. \`codeRarity\` discounts a shared code by how ordinary it is.
 * Without a measured prior, that discount is estimated from whatever pool one
 * query happened to retrieve, and at that size it is noise: decorative border
 * and lettering codes look rare and outrank the codes that describe what a mark
 * actually depicts.
 *
 * Counts are marks, not occurrences: a mark classified under three sections of
 * one category counts once toward that category.
 */

/** Marks sampled, and how many of them carried any design classification. */
export const FREQUENCY_SAMPLE = {
  marks: ${marks},
  classified: ${classified},
  capturedOn: "${captured}",
} as const;

/** Marks carrying each six-digit code, most common first. */
export const SECTION_FREQUENCY: ReadonlyArray<readonly [string, number]> = [
${entries(bySection)}
];

/** Marks carrying any code in each two-digit category, most common first. */
export const CATEGORY_FREQUENCY: ReadonlyArray<readonly [string, number]> = [
${entries(byCategory)}
];
`);
