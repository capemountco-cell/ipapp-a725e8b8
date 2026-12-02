/**
 * What a search engine is told about Bird. Pure — every rule here is asserted
 * in `policy.test.ts` without a request.
 *
 * WHY THIS EXISTS. Justia ranks for "MANIA trademark" because it has one
 * permanent, server-rendered page per serial number, titled the way people
 * search, described in a sentence that carries text no other page has, and
 * listed in a sitemap. Bird already had the page — `/mark/$serial` loads on the
 * server — and none of the rest: no sitemap, a title missing the serial, a
 * description that was a dot-separated list Google rewrites, and no way for a
 * crawler to reach one record from another.
 *
 * The name of the product is written ONCE, here, because it is not final. A
 * rebrand should be one edit to `SITE_NAME`, not a sweep of every head.
 */

export const SITE_NAME = "Bird";

/* ---------- which paths are pages, and which are somebody's session ---------- */

/*
  NEVER CRAWLED. These are a visitor's own state (saved research, an account,
  watches), the operator's panel, a redirect, or an API. A crawler that reaches
  one either sees nothing or sees a page that means nothing to anybody else.
*/
const DISALLOWED = [
  "/aaravos",
  "/account",
  "/saved",
  "/watching",
  "/research/",
  "/share/",
  "/s/",
  "/_serverFn/",
  "/api/",
];

/*
  CRAWLED BUT NOT INDEXED. `/asset/{id}` resolves out of an owner's profile and
  duplicates `/mark/{serial}`, which is the address the index keys on; a profile
  is assembled in the browser, so its HTML is a shell. Links on them are still
  followed — which is why these are `noindex` rather than disallowed.
*/
const NOINDEX = ["/asset/", "/profile/"];

/**
 * Whether a rendered page should be offered to a search index.
 *
 * A SEARCH RESULT IS NEVER A PAGE. `/?q=` is an endless space of inputs, each a
 * live answer that changes as the register does; indexing it would hand Google
 * millions of near-duplicate thin pages and nothing it could rank. The records
 * those searches reach are the pages.
 */
export function isIndexable(path: string, hasQuery: boolean): boolean {
  if (path === "/" && hasQuery) return false;
  const p = path.endsWith("/") ? path : `${path}/`;
  for (const prefix of [...DISALLOWED, ...NOINDEX]) {
    const bare = prefix.endsWith("/") ? prefix : `${prefix}/`;
    if (p.startsWith(bare)) return false;
  }
  return true;
}

/**
 * Whether a route states its OWN canonical — a record or a case, whose address
 * carries a slug the root cannot know. The root emits one for every other
 * indexable page; two canonicals on one page tell a crawler nothing.
 */
export const ownsCanonical = (path: string): boolean =>
  path.startsWith("/mark/") || path.startsWith("/case/");

/**
 * `/robots.txt`. Served by the worker rather than from `public/`, because the
 * Sitemap line has to be an ABSOLUTE URL and the host is not known until a
 * request arrives — the same reason `og:image` stopped being relative.
 */
export function robotsTxt(origin: string): string {
  const lines = ["User-agent: *", "Allow: /"];
  for (const path of DISALLOWED) lines.push(`Disallow: ${path}`);
  // A search result is never a page; see `isIndexable`.
  lines.push("Disallow: /?q=");
  lines.push("Disallow: /*?q=");
  if (origin) lines.push("", `Sitemap: ${origin}/sitemap.xml`);
  return `${lines.join("\n")}\n`;
}

/* ---------- a mark's address ---------- */

/**
 * The words of a mark, as a URL segment: `BUC-EE'S` → `buc-ees`.
 *
 * Apostrophes are dropped rather than turned into a hyphen, so a possessive
 * stays one word. Capped, because a mark can be a sentence and a URL that runs
 * to two hundred characters is truncated by every surface that shows one.
 */
export function slugify(words: string | undefined): string {
  if (!words) return "";
  return words
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/**
 * The canonical address of a US mark. The serial is what resolves it; the slug
 * is what a reader and a search engine see in the URL, and a wrong or missing
 * slug still resolves because the serial is the key.
 */
export function markPath(serial: string, words: string | undefined): string {
  const slug = slugify(words);
  return slug ? `/mark/${serial}/${slug}` : `/mark/${serial}`;
}

/* ---------- an owner's address ---------- */

/**
 * An owner's spelling folded to a URL segment: `APPLE INC.` → `apple-inc`.
 *
 * THE LEGAL FORM IS KEPT, deliberately unlike `normalizeOwnerName`. That key
 * strips it so two spellings of one company compare equal inside a portfolio
 * Bird has already resolved; a public page keyed on it would put "Apple Inc."
 * and "Apple LLC" — two companies — under one heading, which invariant 8
 * forbids. This folds CASING and PUNCTUATION only.
 */
export function ownerSlug(name: string | undefined): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

/**
 * The `ilike` pattern that retrieves an owner slug's candidates from the
 * register spine. A deliberate SUPERSET — anchored at the start so a common
 * word does not flood the page cap, open at the end for trailing punctuation —
 * and `ownerSlug` equality decides, the division every retrieval here follows.
 */
export function ownerPattern(slug: string): string | undefined {
  const words = slug.split("-").filter(Boolean);
  if (words.length === 0 || words.some((w) => !/^[a-z0-9]+$/.test(w))) return undefined;
  return `${words.join("%")}%`;
}

/* ---------- what a search result says ---------- */

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `2017-03-30` → `30 March 2017`. Read off the string, so no timezone moves it. */
export function longDate(iso: string | undefined): string | undefined {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return undefined;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return undefined;
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/** Cuts at a word boundary and marks the cut, never mid-word. */
export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}

/**
 * The words a status reads as inside a sentence. Never "live", "valid",
 * "protected" or any word that interprets the register's state.
 */
const STATUS_WORD: Record<string, string> = {
  registered: "registered",
  granted: "granted",
  pending: "pending",
  allowed: "allowed",
  abandoned: "abandoned",
  expired: "expired",
  cancelled: "cancelled",
};

/**
 * `MANIA Trademark · US Serial Number 87392677` — the two ways anybody searches
 * for one record, by its words and by its number, both in the title.
 */
export function markTitle(serial: string, words: string | undefined): string {
  return words
    ? `${words} Trademark · US Serial Number ${serial}`
    : `US Trademark Serial Number ${serial}`;
}

export interface MarkFacts {
  serial: string;
  words?: string | undefined;
  owner?: string | undefined;
  status?: string | undefined;
  filingDate?: string | undefined;
  classes?: string[] | undefined;
  goods?: string | undefined;
}

/**
 * The description a search result quotes — ONE SENTENCE OF REGISTER FACTS.
 *
 * A sentence because Google keeps a well-formed one and rewrites a list of
 * fragments. The goods and services are what make it worth reading: they are
 * the text no other page has, which is what keeps twelve million record pages
 * from reading as duplicates of each other.
 *
 * "WHOSE RECORDED OWNER IS", NEVER "IS A TRADEMARK OF". § Language forbids
 * stating ownership as an unconditional legal conclusion, and the register
 * records an owner — it does not settle who owns a right.
 */
export function markDescription(facts: MarkFacts, max = 160): string {
  const name = facts.words ?? `Serial number ${facts.serial}`;
  const word = facts.status ? STATUS_WORD[facts.status] : undefined;
  const article = word && /^[aeiou]/.test(word) ? "an" : "a";
  const head = `${name} is ${article}${word ? ` ${word}` : ""} US trademark${
    facts.owner ? ` whose recorded owner is ${facts.owner}` : ""
  }.`;

  const date = longDate(facts.filingDate);
  const classes = facts.classes?.length
    ? ` in class${facts.classes.length > 1 ? "es" : ""} ${facts.classes.join(", ")}`
    : "";
  const goods = facts.goods?.trim()
    ? ` for ${facts.goods.trim().replace(/^./, (c) => c.toLowerCase())}`
    : "";
  const tail = date || classes || goods ? ` Filed${date ? ` ${date}` : ""}${classes}${goods}.` : "";

  return clip(`${head}${tail}`, max);
}

/* ---------- structured data ---------- */

/**
 * JSON-LD for a `<script>` element. `<` is escaped so a mark's own text can
 * never close the script — a register value is input Bird did not write.
 */
export function jsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function breadcrumbs(origin: string, trail: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: step.name,
      item: `${origin}${step.path}`,
    })),
  };
}

export function website(origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${origin}/`,
  };
}

/* ---------- sitemaps ---------- */

/** One sitemap file per four-digit serial prefix: at most 10,000 URLs each. */
export const SITEMAP_PREFIX = /^\d{4}$/;

/** The serial range a prefix covers, as the half-open string bounds a query takes. */
export function prefixRange(prefix: string): { from: string; to: string } {
  const next = String(Number(prefix) + 1).padStart(4, "0");
  return { from: `${prefix}0000`, to: `${next}0000` };
}

/**
 * Every four-digit prefix between two serials, inclusive — the fallback when
 * the spine cannot say which prefixes it actually holds. An empty sitemap is
 * valid and costs a crawler one request, so over-listing is safe where
 * under-listing would silently hide records.
 */
export function prefixesBetween(min: string, max: string): string[] {
  if (!/^\d{8}$/.test(min) || !/^\d{8}$/.test(max)) return [];
  const out: string[] = [];
  for (let p = Number(min.slice(0, 4)); p <= Number(max.slice(0, 4)); p += 1) {
    out.push(String(p).padStart(4, "0"));
  }
  return out;
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function sitemapIndex(origin: string, paths: string[]): string {
  const body = paths
    .map((p) => `  <sitemap><loc>${escapeXml(`${origin}${p}`)}</loc></sitemap>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

/**
 * A URL set. An entry may carry `lastmod` — a DATE the page's content last
 * changed — and only when Bird knows one; a guessed lastmod teaches a crawler
 * to ignore the field on every page.
 */
export function urlSet(
  origin: string,
  paths: Array<string | { path: string; lastmod?: string | undefined }>,
): string {
  const body = paths
    .map((entry) => {
      const { path, lastmod } =
        typeof entry === "string" ? { path: entry, lastmod: undefined } : entry;
      const mod =
        lastmod && /^\d{4}-\d{2}-\d{2}$/.test(lastmod) ? `<lastmod>${lastmod}</lastmod>` : "";
      return `  <url><loc>${escapeXml(`${origin}${path}`)}</loc>${mod}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** The pages that are not records: the front door, the litigation hub and the filing preparation. */
export const STATIC_PAGES = ["/", "/cases", "/register"];
