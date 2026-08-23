/**
 * Reading a pasted ARTICLE address — the names it is about, not the site it is on.
 *
 * WHY THIS EXISTS. Pasting
 * `techcrunch.com/2025/05/08/social-media-startup-fizz-sues-instacart-and-partiful-…`
 * made prop announce "Searching the register for “techcrunch”, the company the
 * domain names." TechCrunch is the PUBLISHER. The article is about Fizz suing
 * Instacart and Partiful over the FIZZ mark, and every one of those is a company
 * somebody might reasonably want the register's answer on. The publisher is the
 * one company on the page nobody was asking about.
 *
 * prop already held this rule and applied it in two other places. `PLATFORMS` in
 * `search-intent.ts` refuses an Instagram profile because "that address names
 * Instagram, not the company whose page it is", and the logo funnel states it
 * outright: a name written in the page beats a domain in the address bar,
 * because the domain names the publisher and the article is about somebody else.
 * The typed-URL path never learned it.
 *
 * THE PATH IS THE EVIDENCE, AND IT IS STRUCTURAL RATHER THAN A LIST OF HOSTS.
 * `techcrunch.com` is a company. `techcrunch.com/2025/05/08/<twelve words>/` is
 * an article. A date segment and a long hyphenated slug are a regex, so this
 * needs no registry of publications to maintain and no model to notice — and
 * every publication that has not been thought of yet is covered.
 *
 * THE ADDRESS IS READ, NEVER FETCHED. Retrieving the page would be scraping,
 * which § Out of scope forbids; the slug is text somebody already handed over.
 * Everything below is therefore a claim about the URL and never about the
 * article — prop cannot know what the piece says, and does not pretend to.
 *
 * WHAT THIS DELIBERATELY DOES NOT DO IS CHOOSE. Measured on the URL above, the
 * two obvious deterministic rules disagree: most-repeated picks `fizz`, which is
 * right, and first-non-stopword picks `social`, which is not. A heuristic that
 * is right on the example it was written for and wrong on the next one is worse
 * than no guess at all — so this module extracts CANDIDATES and the screen
 * offers them. `article-subject.ts` is where a model ranks them, and even that
 * chooses only from what this produced.
 */

/**
 * Path segments that are structure rather than subject.
 *
 * Deliberately short. This is not a stopword list trying to be complete — it
 * covers the segments publications actually use around a story, and anything it
 * misses becomes one extra candidate on screen rather than a wrong answer.
 */
const PATH_NOISE = new Set([
  "article",
  "articles",
  "blog",
  "news",
  "story",
  "stories",
  "post",
  "posts",
  "p",
  "amp",
  "index",
  "html",
  "htm",
  "en",
  "en-us",
  "en-gb",
  "www",
]);

/**
 * Words a headline is BUILT from rather than ABOUT.
 *
 * Two groups, and the second is the one worth defending: prop's own subject
 * vocabulary. An article that reaches this product is very often about a
 * lawsuit, so "trademark", "infringement" and "sues" are nearly guaranteed to
 * appear and are nearly guaranteed not to be the brand. Leaving them in would
 * put "Trademark" at the top of the candidates on exactly the articles this
 * feature exists for.
 */
const HEADLINE_NOISE = new Set([
  // structure
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "for",
  "to",
  "in",
  "on",
  "at",
  "by",
  "with",
  "from",
  "as",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "he",
  "she",
  "they",
  "them",
  "their",
  "after",
  "before",
  "over",
  "under",
  "into",
  "out",
  "up",
  "down",
  "off",
  "about",
  "against",
  "amid",
  "via",
  "per",
  "than",
  "then",
  "but",
  "not",
  "new",
  "old",
  "first",
  "last",
  "next",
  "more",
  "most",
  "less",
  "least",
  "how",
  "why",
  "what",
  "when",
  "where",
  "who",
  "which",
  "now",
  "here",
  "you",
  "your",
  "our",
  "ours",
  "we",
  "one",
  "two",
  "three",
  "all",
  "some",
  "can",
  "cant",
  "will",
  "wont",
  "would",
  "should",
  "could",
  "may",
  "might",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "get",
  "got",
  "make",
  "made",
  "just",
  "still",
  "also",
  "even",
  "back",
  "way",
  "make",
  "take",
  "big",
  // reporting verbs and business-press filler
  "says",
  "said",
  "announces",
  "announced",
  "launches",
  "launched",
  "unveils",
  "reveals",
  "revealed",
  "reports",
  "reported",
  "raises",
  "raised",
  "acquires",
  "acquired",
  "buys",
  "bought",
  "sells",
  "sold",
  "adds",
  "gets",
  "brings",
  "plans",
  "hits",
  "faces",
  "wins",
  "loses",
  "files",
  "filed",
  "joins",
  "startup",
  "startups",
  "company",
  "companies",
  "firm",
  "app",
  "apps",
  "platform",
  "service",
  "tool",
  "product",
  "brand",
  "business",
  "maker",
  "social",
  "media",
  "tech",
  "million",
  "billion",
  "funding",
  "round",
  "users",
  "exclusive",
  "report",
  "review",
  "deal",
  // prop's own subject vocabulary — see the note above
  "trademark",
  "trademarks",
  "patent",
  "patents",
  "copyright",
  "ip",
  "infringement",
  "infringing",
  "sues",
  "sued",
  "sue",
  "suit",
  "lawsuit",
  "litigation",
  "dispute",
  "claim",
  "claims",
  "court",
  "judge",
  "ruling",
  "settlement",
  "settles",
  "settled",
  "injunction",
  "uspto",
  "filing",
]);

/** A date segment: `2025`, `05`, `08`. Publications put at least one in a path. */
const DATE_SEGMENT = /^(?:19|20)\d{2}$|^\d{1,2}$/;

/** Enough hyphenated words that the segment is a headline and not a page name. */
const SLUG_WORDS = 4;

export interface ArticleReading {
  /** The company the domain names — the publisher, and never the subject. */
  publisher: string;
  /**
   * Name-like words from the slug, in the order the headline used them and
   * de-duplicated. Candidates, not an answer.
   */
  candidates: string[];
  /**
   * Candidates that appeared MORE THAN ONCE in the slug, strongest first.
   *
   * Repetition is the one signal in a headline that is genuinely evidence
   * rather than a guess about grammar: "fizz-sues-…-over-new-fizz-app" says the
   * word twice because the piece is about it. It is reported rather than
   * obeyed — it decides nothing on its own, and it is what the deterministic
   * fallback leads with when no model answers.
   */
  repeated: string[];
}

const words = (segment: string): string[] =>
  segment
    .toLowerCase()
    .replace(/\.(?:html?|php|aspx?)$/, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * Whether a path reads as one story rather than as a section or a home page.
 *
 * A date segment OR a long hyphenated slug. Either alone is enough: plenty of
 * publications drop the date, and plenty of company sites have `/about-us`,
 * which is two words and stays below the bar.
 */
export function isArticlePath(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return false;

  const hasDate = segments.some((segment) => DATE_SEGMENT.test(segment));
  const hasSlug = segments.some((segment) => words(segment).length >= SLUG_WORDS);
  return hasDate ? segments.length > 1 : hasSlug;
}

/**
 * The names an article address offers, or nothing when it is not an article.
 *
 * `publisher` is what the OLD behaviour searched for, kept so the screen can
 * offer it as one more candidate — a piece on a publication's own site really
 * might be about that publication, and prop is not required to decide.
 */
export function readArticleUrl(pathname: string, publisher: string): ArticleReading | undefined {
  if (!isArticlePath(pathname)) return undefined;

  const counts = new Map<string, number>();
  const order: string[] = [];

  for (const segment of pathname.split("/").filter(Boolean)) {
    if (PATH_NOISE.has(segment.toLowerCase())) continue;
    if (DATE_SEGMENT.test(segment)) continue;

    for (const word of words(segment)) {
      // A bare number in a headline is a figure, not a name.
      if (/^\d+$/.test(word)) continue;
      // Two letters names nothing, and every slug is full of them.
      if (word.length < 3) continue;
      if (HEADLINE_NOISE.has(word)) continue;
      if (word === publisher.toLowerCase()) continue;

      const seen = counts.get(word) ?? 0;
      counts.set(word, seen + 1);
      if (seen === 0) order.push(word);
    }
  }

  if (order.length === 0) return undefined;

  return {
    publisher,
    candidates: order,
    repeated: order
      .filter((word) => (counts.get(word) ?? 0) > 1)
      .sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)),
  };
}
