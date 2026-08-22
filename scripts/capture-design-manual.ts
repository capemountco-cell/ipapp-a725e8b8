/**
 * Regenerates `src/services/live/design-code-names.ts`.
 *
 * WHAT THIS FETCHES. USPTO's Design Search Code Manual — every category,
 * division and section of the taxonomy trademark examiners classify figurative
 * marks with, under USPTO's own names.
 *
 * WHY IT EXISTS. prop showed design codes as bare six-digit numbers because the
 * names were believed unreachable. They are not: `tmdesigncodes.uspto.gov`
 * proxies a browse endpoint that returns a whole category per request, with no
 * credential. Naming a code turns "03.09.02" into "Small mammals other than
 * rabbits, mice…", which is the difference between a reference number and a
 * reader being able to check the match.
 *
 * TWO SHAPES THAT WILL RUIN THE OUTPUT IF MISSED, both learned by probing:
 *
 * 1. A nested node's `id` is only its OWN two digits. Division 01 of category
 *    03 and division 01 of category 05 both report "01", so a code has to be
 *    composed from the nesting path. Keying on the bare id collapses all thirty
 *    categories onto whichever one used that number first.
 * 2. `hits` is a flat array, not Elasticsearch's usual `hits.hits`.
 *
 * HOW TO RUN IT.
 *
 *     bun run scripts/capture-design-manual.ts > src/services/live/design-code-names.ts
 *
 * Thirty requests, a few seconds. Re-run when USPTO revises the manual.
 */
export {};

const URL_ = "https://tmdesigncodes.uspto.gov/dscm/proxy/api/search";
const CODE = /^\d{2}(\.\d{2}){0,2}$/;

interface Node {
  id?: string | null;
  name?: string | null;
  division?: Node[] | null;
  subdivision?: Node[] | null;
}

const clean = (value: unknown): string =>
  String(value ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

async function fetchCategory(category: string): Promise<Node | undefined> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(URL_, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, division: "", subdivision: "" }),
      signal: AbortSignal.timeout(40_000),
    }).catch(() => undefined);

    if (response?.ok) {
      const body = (await response.json().catch(() => undefined)) as
        { hits?: Array<{ _source?: Node }> } | undefined;
      const source = body?.hits?.[0]?._source;
      if (source) return source;
    }
    await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
  }
  return undefined;
}

const manual = new Map<string, string>();

function add(node: Node, prefix = ""): string {
  const own = clean(node.id);
  const code = prefix ? `${prefix}.${own}` : own;
  const name = clean(node.name);
  if (CODE.test(code) && name) manual.set(code, name);
  return code;
}

for (let n = 1; n <= 31; n += 1) {
  const category = String(n).padStart(2, "0");
  const source = await fetchCategory(category);
  const before = manual.size;

  if (source) {
    const c = add(source);
    for (const division of source.division ?? []) {
      const d = add(division, c);
      for (const section of division.subdivision ?? []) add(section, d);
    }
  }
  console.error(`  ${category}: +${manual.size - before} (total ${manual.size})`);
}

const rows = [...manual]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([code, name]) => `  ["${code}", ${JSON.stringify(name)}],`)
  .join("\n");

const counts = {
  categories: [...manual.keys()].filter((c) => !c.includes(".")).length,
  divisions: [...manual.keys()].filter((c) => c.split(".").length === 2).length,
  sections: [...manual.keys()].filter((c) => c.split(".").length === 3).length,
};

process.stdout.write(`/**
 * USPTO's Design Search Code Manual — the taxonomy, under USPTO's own names.
 *
 * GENERATED — do not edit by hand. Regenerate with:
 *
 *     bun run scripts/capture-design-manual.ts > src/services/live/design-code-names.ts
 *
 * ${manual.size} entries: ${counts.categories} categories, ${counts.divisions} divisions, ${counts.sections} sections.
 *
 * These are the names an examiner classifies a figurative mark under, so a code
 * shown beside its name is something a reader can check rather than a reference
 * number they have to take on trust. Retrieved from USPTO with no credential.
 *
 * Server-side only in practice: at roughly 87 KB this has no business in a
 * client bundle, and the only caller is the design comparison, which runs on
 * the server anyway.
 */

export const DESIGN_CODE_NAMES: ReadonlyArray<readonly [string, string]> = [
${rows}
];
`);
