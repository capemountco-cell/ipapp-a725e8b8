/**
 * What did someone just hand prop?
 *
 * One input takes a company name, a brand, a URL, a serial number, a list, or a
 * file, and the right search runs. This module decides which — for text. Files
 * are classified by `file-intent.ts`, because a byte inspection is a different
 * problem from reading a string.
 *
 * DELIBERATELY DETERMINISTIC, NOT A MODEL. A serial number is eight digits; a
 * URL is a URL. Handing that to a language model would add latency, cost a
 * metered call, and make the same input classify differently on different days —
 * three costs for a decision that regular expressions settle exactly. prop
 * spends a model where only a model can help, which is reading a picture.
 *
 * IT IS ALSO INSPECTABLE, and that is the point that matters to a reader. The
 * screen can say "read as a USPTO serial number" and be right every time,
 * rather than "the model thought this looked like a serial number". Every
 * classification below is a rule someone can check.
 *
 * Pure — no I/O.
 *
 * The `article` kind below is the one place that rule bends, and it bends in
 * the direction the rule already points: reading the ADDRESS stays a regex, and
 * only the question of WHICH name in a headline matters is handed to a model —
 * in `article-subject.ts`, on submit, choosing from candidates extracted here.
 */
import type { SearchSubject } from "@/domain/types";
import { readArticleUrl } from "./article-intent";
import { printNumber } from "./live/patent-drawing";
import { isLegalSuffix, normalizeOwnerName } from "./normalize";

export type IntentKind =
  /** 7–8 digits: a USPTO application serial number. Looked up directly. */
  | "serial"
  /**
   * A granted US patent, by its own number. `RE47,533`, `D900,000`, `11,000,000`.
   *
   * ITS OWN KIND BECAUSE THE NUMBER IS NOT A NAME, and reading it as one is how
   * this arrived: pasted "AAA Internet Publishing Inc.'s US Patent No.
   * RE47,533" from a news story, prop split it on the comma and ran two mark
   * landscapes — one for "…US Patent No. RE47" and one for "533" — and reported
   * that no US mark reads either. A patent citation is the single most precise
   * thing anybody can hand this product, and it was the one input that reached
   * the least useful answer on the screen.
   */
  | "patent"
  /** A registration number. Fewer digits, and only when explicitly marked. */
  | "registration"
  /** A web address. The domain names a company; prop searches for that. */
  | "url"
  /**
   * A web address pointing at ONE STORY rather than at a company.
   *
   * Its own kind because the domain is the wrong answer here and prop can prove
   * it from the path: `techcrunch.com` is a company, `techcrunch.com/2025/05/08/
   * <twelve words>/` is an article, and the publisher is the one company on the
   * page nobody was asking about. `terms` carries the names the headline offers;
   * nothing runs until one is chosen.
   */
  | "article"
  /** Several terms separated by commas. Each becomes its own search. */
  | "list"
  /**
   * prop read the input but will not search it, and says why.
   *
   * Its own kind rather than an empty `entity`, which is what this was first.
   * Collapsing "I cannot name a company from this" into the ordinary case made
   * every downstream check — should suggestions open, should a search run —
   * treat a refusal as a normal name search, and a platform URL came back with
   * a dropdown of unrelated marks over the explanation.
   */
  | "unsupported"
  /** A company, brand, person or product name. The ordinary case. */
  | "entity";

export interface SearchIntent {
  kind: IntentKind;
  /** What prop will actually search with, after cleaning. */
  query: string;
  /** For a list, every term in it. Single-element for everything else. */
  terms: string[];
  /**
   * How prop read the input, in a reader's words. Shown on screen, because a
   * search that silently reinterprets what someone typed is a search they
   * cannot correct.
   */
  reading: string;
  /**
   * Set when a trailing qualifier named a register — "iPod design patents".
   *
   * The KIND stays `entity`, because the search that runs is still the search
   * for the name; this says which register the person asked about, so the
   * screen can also run that search rather than only explaining the swap.
   */
  asset?: AssetIntent | undefined;
  /** Which kind of patent, when the qualifier said. See `PatentKind`. */
  patentKind?: PatentKind | undefined;
  /**
   * Set when the term carries a LEGAL FORM — "Helion Energy, Inc.", "Fitbit
   * Inc.", "Acme LLC".
   *
   * A legal form is the one thing in a typed name that says "this is an
   * organisation" and cannot mean anything else, so it settles the question
   * every other input leaves open: is this a MARK or a COMPANY? The screen
   * leads with entity resolution rather than with the mark landscape, because
   * a company's own name usually reads on no mark at all — searching one and
   * announcing "No US mark has this name" answers a question nobody asked.
   */
  organisation?: boolean | undefined;
  /** The original text, unmodified, so a screen can offer to search it as-is. */
  raw: string;
}

/**
 * Multi-part public suffixes prop recognises.
 *
 * NOT the full Public Suffix List, which is thousands of entries and a
 * dependency prop does not need for this. These are the common commercial
 * second-level suffixes; anything else falls back to "the label before the last
 * one", which is right for every single-part suffix and wrong only for an
 * unlisted multi-part one. The failure is visible rather than silent — prop
 * shows what it read, so "co" appearing as a company name is obvious and
 * correctable by typing the name instead.
 */
const MULTI_PART_SUFFIXES = new Set([
  "co.uk",
  "org.uk",
  "ac.uk",
  "gov.uk",
  "co.jp",
  "co.kr",
  "co.nz",
  "co.za",
  "co.in",
  "com.au",
  "com.br",
  "com.cn",
  "com.mx",
  "com.sg",
  "com.tr",
  "com.tw",
  "net.au",
  "org.au",
]);

/**
 * Hosts that name a platform rather than a company, with the name to print.
 *
 * The display name is stored rather than derived: `companyFromDomain` lowercases
 * a domain's own spelling, so the sentence read "That is a instagram page" —
 * wrong article, wrong capital.
 */
const PLATFORMS = new Map([
  ["instagram.com", "Instagram"],
  ["facebook.com", "Facebook"],
  ["twitter.com", "Twitter"],
  ["x.com", "X"],
  ["linkedin.com", "LinkedIn"],
  ["youtube.com", "YouTube"],
  ["tiktok.com", "TikTok"],
  ["amazon.com", "Amazon"],
  ["etsy.com", "Etsy"],
  ["shopify.com", "Shopify"],
  ["myshopify.com", "Shopify"],
  ["github.com", "GitHub"],
  ["medium.com", "Medium"],
  ["substack.com", "Substack"],
  ["wordpress.com", "WordPress"],
  ["wixsite.com", "Wix"],
  ["squarespace.com", "Squarespace"],
]);

const looksLikeUrl = (text: string): boolean =>
  /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/|$|\?|#)/i.test(text) && !text.includes(" ");

/** `https://techcrunch.com/2025/05/08/fizz-sues/?utm=x` → `/2025/05/08/fizz-sues/`. */
export function pathFrom(text: string): string {
  const trimmed = text.trim().replace(/^[a-z]+:\/\//i, "");
  const slash = trimmed.indexOf("/");
  if (slash === -1) return "";
  // Query and fragment are tracking and anchors, never headline words.
  return trimmed.slice(slash).split(/[?#]/)[0] ?? "";
}

/** `https://shop.buc-ees.com/x` → `buc-ees.com`. */
export function registrableDomain(text: string): string | undefined {
  const trimmed = text.trim().replace(/^[a-z]+:\/\//i, "");
  const host = (trimmed.split(/[/?#]/)[0] ?? "").toLowerCase().replace(/^www\./, "");
  if (!host.includes(".")) return undefined;

  const labels = host.split(".").filter(Boolean);
  if (labels.length < 2) return undefined;

  const lastTwo = labels.slice(-2).join(".");
  const take = MULTI_PART_SUFFIXES.has(lastTwo) ? 3 : 2;
  return labels.slice(-take).join(".");
}

/**
 * The company a domain names, as a search term.
 *
 * `buc-ees.com` → `buc ees`. Hyphens and dots become spaces because a domain
 * cannot contain a space and a company name usually does — "buc-ees" is one
 * token to a search engine and two words to a person.
 */
export function companyFromDomain(domain: string): string | undefined {
  const labels = domain.split(".");
  const lastTwo = labels.slice(-2).join(".");
  const suffixLabels = MULTI_PART_SUFFIXES.has(lastTwo) ? 2 : 1;
  const name = labels.slice(0, Math.max(0, labels.length - suffixLabels)).join(" ");

  const cleaned = name.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned.length >= 2 ? cleaned : undefined;
}

/**
 * A GRANTED PATENT NUMBER, out of a bare input or out of a sentence citing one.
 *
 * TWO WAYS IN, and both are deterministic. A CITATION says so in words — "US
 * Patent No. RE47,533", "Pat. No. 11,000,000" — which is how a patent appears
 * in every news story, court filing and press release, and is exactly what
 * somebody pastes. A BARE NUMBER qualifies only when it carries a series
 * prefix: `RE` reissue, `D` design, `PP` plant.
 *
 * A BARE RUN OF DIGITS IS LEFT AS A TRADEMARK SERIAL, deliberately. `11000000`
 * is a plausible serial and a real utility patent and nothing in the string
 * decides which, so prop keeps the reading it already had rather than swapping
 * one confident guess for another. The citation form is what resolves it: with
 * "Patent No." in front of it the ambiguity is gone, and the words came from
 * whoever typed them.
 */
const PATENT_CITATION =
  /\b(?:u\.?s\.?\s*)?(?:patent|pat\.)\s*(?:no\.?|number|#)?\s*((?:RE|D|PP)?\s?\d[\d,]*)/i;
const PATENT_BARE = /^(RE|D|PP)\s?(\d[\d,]*)$/i;

const SERIAL = /^\d{7,8}$/;
const REGISTRATION = /^(?:reg(?:istration)?\.?\s*(?:no\.?|#)?\s*)(\d{6,8})$/i;

/**
 * How many comma-separated terms prop will resolve at once.
 *
 * Each term is a full entity resolution — several register requests — so a
 * fifty-name paste is fifty times that. The cap is stated in the reading rather
 * than applied silently: a list that quietly loses its tail is a partial answer
 * presented as a complete one.
 */
/**
 * Asset-type words somebody adds to say WHAT THEY WANT, not what it is called.
 *
 * "iPod design patents" is a request for patents, and prop searched the
 * trademark register for a mark literally reading "iPod design patents" — then
 * reported, correctly and uselessly, that no US mark has that name. The whole
 * screen answered a question nobody asked, and the one word that said so
 * ("patents") was sitting in the input the entire time.
 *
 * TRAILING ONLY, because that is where the qualifier actually goes. "Apple
 * patents", "Nike trademarks", "iPod design patents" — the name comes first and
 * the kind is appended. Leading forms ("patents held by Apple") are left alone
 * rather than guessed at: a rule that fires on half the phrasings and misfires
 * on the rest is worse than one that fires on the common one and says nothing
 * about the others.
 */
const ASSET_TAIL =
  /\s+(?:(?:design|utility|plant|us|u\.s\.|american|registered|granted)\s+)*(patents?|trade\s?marks?|service\s?marks?)$/i;

/** The same modifiers, anchored so they can be peeled off what is left. */
const ASSET_MODIFIER = /\s*\b(?:design|utility|plant|us|u\.s\.|american|registered|granted)$/i;

export type AssetIntent = "patent" | "trademark";

/**
 * Which KIND of patent the qualifier named, when it named one.
 *
 * A US design patent is a different instrument from a utility patent, and the
 * modifier run already carried the word — "iPod design patents" — while
 * `readAssetIntent` peeled it off and dropped it on the floor. Keeping it is
 * what lets the search answer the question that was actually typed rather than
 * a broader one, and it costs nothing: the word was already being matched in
 * order to be removed.
 *
 * The other modifiers (`us`, `registered`, `granted`) say nothing about kind
 * and are deliberately not represented here — a value for them would be a
 * distinction prop could not act on.
 */
export type PatentKind = "design" | "utility" | "plant";

const PATENT_KIND = /\b(design|utility|plant)\b/i;

export interface AssetIntentReading {
  term: string;
  asset: AssetIntent;
  /**
   * Set only when the qualifier said which kind. Absent means "patents" with
   * no narrowing, which is a real answer rather than a missing one.
   */
  patentKind?: PatentKind | undefined;
}

/**
 * The name inside a phrase like "iPod design patents", and which register the
 * qualifier named.
 *
 * `undefined` when there is no qualifier, and — deliberately — also when
 * stripping it would leave nothing. "patents" alone is somebody searching for
 * the word, and PATENT is a real mark; removing the only word in the box would
 * turn a search into an empty one.
 */
export function readAssetIntent(text: string): AssetIntentReading | undefined {
  const match = ASSET_TAIL.exec(text);
  if (!match?.[1]) return undefined;

  /*
   * The modifier run is stripped from the REMAINDER too, not just consumed by
   * the tail. "design patents" matches at the space, leaving "design" behind —
   * and "design" is a modifier, not a company. Without this the phrase became a
   * search for a mark reading DESIGN, which is the same class of confident
   * wrong answer the whole rule exists to remove.
   */
  let term = text.slice(0, match.index).trim();
  for (let previous = ""; term !== previous;) {
    previous = term;
    term = term.replace(ASSET_MODIFIER, "").trim();
  }
  if (!term) return undefined;

  const asset: AssetIntent = /patent/i.test(match[1]) ? "patent" : "trademark";
  if (asset !== "patent") return { term, asset };

  /*
   * The kind is read from what was REMOVED, which is everything after the name
   * — both the run the tail consumed and the run peeled off the remainder. A
   * mark can be called DESIGN, so the word only counts as a qualifier here
   * because it sits inside the phrase this function has already decided is one.
   */
  const kind = PATENT_KIND.exec(text.trim().slice(term.length))?.[1]?.toLowerCase();
  return kind ? { term, asset, patentKind: kind as PatentKind } : { term, asset };
}

/**
 * How many names one paste is allowed to check.
 *
 * RAISED FROM 8 ON A MEASUREMENT, NOT ON A PREFERENCE. Eight was set when a
 * list meant something somebody typed with commas; a list PASTED one name per
 * line is routinely longer, and the first real one was seventeen — so the cap
 * was cutting nine names off the ordinary case and saying so, which is honest
 * and still the wrong answer.
 *
 * WHAT IT COSTS WAS MEASURED RATHER THAN FEARED. All seventeen, run against
 * the live index on the OPEN tier — the slow case, ten rows a page — settled
 * in **5.1 seconds with no term failing**, because the landscape walk stops on
 * relevance and a short brand name resolves in a page or two. The parallel
 * burst that looked like the risk is not one at this size.
 *
 * AND IT IS STILL A CAP, because the pathological paste is real: two hundred
 * lines out of a spreadsheet is one gesture, and the walk is up to
 * `TRADEMARK_LIMITS.maxPages` requests PER TERM against an open tier metered
 * by the month. Twenty-five clears any list a person actually assembles by
 * hand and bounds the one they did not mean to send. The reading states the
 * cap and the true total whenever it binds — a truncated batch that looks
 * complete is the failure this whole module is arranged against.
 */
export const MAX_LIST_TERMS = 25;

/**
 * What separates one term from the next: a LINE BREAK, or every comma except
 * one sitting directly between two digits.
 *
 * A LINE BREAK IS THE ONE SEPARATOR NOBODY HAS TO BE TAUGHT. A list of names
 * arrives from a spreadsheet column, a note or a chat message with one name per
 * line, and it needs no rule about which commas count — a newline is never part
 * of a company name, so unlike the comma it takes no exception at all.
 *
 * IT IS ALSO WHY THE PASTE IS INTERCEPTED. A single-line `<input>` replaces
 * every newline with a SPACE before any handler downstream sees the value —
 * measured in Chromium against the real field — so by the time this function
 * runs, "Ask jeeves" and "Excite Delicious" are the same shape and nothing can
 * tell them apart. The rule lives here because `?q=` can carry a line break
 * too; the landing page keeps the boundaries alive long enough to reach it.
 */
const LIST_SEPARATOR = /[\r\n]+|(?<!\d),|,(?!\d)/;

/** Whether the text carries anything `LIST_SEPARATOR` would split on. */
const HAS_SEPARATOR = /[\r\n]|,/;

/**
 * Whether a term NAMES AN ORGANISATION, by ending in a legal form.
 *
 * ASKED OF `normalizeOwnerName` RATHER THAN OF A LIST KEPT HERE. That function
 * already strips exactly this vocabulary in order to compare owner strings, so
 * "the normalizer recognised a legal form and a name remained" is the whole
 * test — and it needs no second copy of the suffixes to drift from the first.
 * Invariant 5: normalization lives in `normalize.ts`.
 *
 * A term that is NOTHING but a legal form is not a company name either, and
 * falls out for free: `normalizeOwnerName("Inc.")` returns `inc` unchanged, so
 * nothing was stripped. That is the term the comma split was inventing.
 */
export function namesOrganisation(term: string): boolean {
  const bare = term
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const key = normalizeOwnerName(term);
  return key.length > 0 && key !== bare;
}

/**
 * A COMMA BEFORE A LEGAL FORM IS PART OF THE NAME, NOT A DELIMITER.
 *
 * `Helion Energy, Inc.` is how a US company writes itself, and splitting on
 * that comma made Bird check the register for marks reading "Inc." — 120 of
 * them, 44 live, on a panel headed "2 names checked against the register".
 * The count was right and the question was absurd.
 *
 * Same shape as the thousands-separator rule above and fixed the same way: the
 * split is done, then the fragments that were never terms are put back. A
 * fragment qualifies only when it is NOTHING but a legal form and something
 * precedes it, so `Nike, Inc., Adidas AG` still reads as two companies and a
 * lone `Inc` typed on its own is left exactly as typed.
 */
function rejoinLegalForms(terms: string[]): string[] {
  return terms.reduce<string[]>((joined, term) => {
    const previous = joined.at(-1);
    if (previous !== undefined && isLegalSuffix(term)) {
      joined[joined.length - 1] = `${previous}, ${term}`;
      return joined;
    }
    joined.push(term);
    return joined;
  }, []);
}

/**
 * Reads a typed input.
 *
 * Order matters and is from most specific to least: an eight-digit string is a
 * serial number and nothing else, while almost anything can be a company name,
 * so `entity` is the fallback rather than a match.
 */
/**
 * The patent number in a string, normalised to the register's own spelling.
 *
 * `printed` keeps the commas, because that is how a patent is written and how
 * a reader will check prop against the story they pasted from; `number` is what
 * a request is keyed by. `printNumber` is the single copy of the spelling rules
 * and every one of them was probed against the live document endpoint — a
 * design grant needs its `D`, padding must go, a country and kind code must go.
 */
export function readPatentNumber(text: string): { number: string; printed: string } | undefined {
  const bare = PATENT_BARE.exec(text);
  const cited = bare ? undefined : PATENT_CITATION.exec(text);
  const written = bare ? `${bare[1] ?? ""}${bare[2] ?? ""}` : cited?.[1];
  if (!written) return undefined;

  const number = printNumber(written.replace(/\s+/g, ""));
  if (!number) return undefined;

  /*
    A CITATION IS ONLY TRUSTED WHEN THE WORDS ARE THERE OR THE SERIES IS. A bare
    run of digits stays a trademark serial — see `PATENT_CITATION` — so the
    prefix-less form has to have been introduced by "Patent No.".
  */
  return { number, printed: written.trim().toUpperCase() };
}

export function readIntent(input: string): SearchIntent {
  const raw = input;
  const text = input.trim();

  if (!text) {
    return { kind: "entity", query: "", terms: [], reading: "", raw };
  }

  const registration = REGISTRATION.exec(text);
  if (registration?.[1]) {
    return {
      kind: "registration",
      query: registration[1],
      terms: [registration[1]],
      reading: `Read as US registration number ${registration[1]}.`,
      raw,
    };
  }

  /*
    A GRANTED PATENT, BEFORE ANYTHING ELSE LOOKS AT THE STRING.

    Ahead of the list rule because a citation carries a comma, and ahead of the
    URL rule because "Pat. No. 11,000,000" contains no scheme but a sentence
    around it might. It is deliberately BEHIND the registration rule, which is
    an explicit trademark form and cannot collide.
  */
  const patent = readPatentNumber(text);
  if (patent) {
    return {
      kind: "patent",
      query: patent.number,
      terms: [patent.number],
      reading: `Read as US patent ${patent.printed}. Opening that patent directly.`,
      raw,
    };
  }

  if (SERIAL.test(text)) {
    return {
      kind: "serial",
      query: text,
      terms: [text],
      reading: `Read as a USPTO serial number. Opening that record directly.`,
      raw,
    };
  }

  if (looksLikeUrl(text)) {
    const domain = registrableDomain(text);
    const company = domain ? companyFromDomain(domain) : undefined;

    if (company) {
      /*
       * A platform host names the platform, not the company whose page it is.
       * Searching "instagram" for someone who pasted an Instagram profile would
       * return Instagram's own portfolio, which is a confident wrong answer —
       * so prop says what it cannot do instead of answering the wrong question.
       */
      const platform = domain ? PLATFORMS.get(domain) : undefined;
      if (platform) {
        return {
          kind: "unsupported",
          query: "",
          terms: [],
          reading: `That address names ${platform}, not the company whose page it is — Bird cannot tell those apart from a URL. Search the brand or company name instead.`,
          raw,
        };
      }

      /*
       * ONE STORY, NOT ONE COMPANY.
       *
       * Checked before the plain-domain answer, because the plain answer is
       * confidently wrong here: it announced "Searching the register for
       * “techcrunch”, the company the domain names" for an article about Fizz
       * suing Instacart and Partiful. The publisher is the one company on that
       * page nobody was asking about — the same rule `PLATFORMS` above already
       * applies to a profile URL, and the logo funnel already applies to a
       * screenshot's address bar.
       *
       * The path is READ, never fetched. Scraping is out of scope, and the slug
       * is text the reader already handed over.
       */
      const article = readArticleUrl(pathFrom(text), company);
      if (article) {
        return {
          kind: "article",
          // Nothing runs until a name is chosen — see `reading`.
          query: "",
          terms: [...article.candidates, company],
          reading: `Read as one article on ${domain ?? company}. The domain names the publisher, not what the piece is about — pick the name to search.`,
          raw,
        };
      }

      return {
        kind: "url",
        query: company,
        terms: [company],
        reading: `Read as a web address. Searching the register for “${company}”, the company the domain names.`,
        raw,
      };
    }
  }

  /*
    A list, but only when the separators produce more than one real term. A
    trailing comma is a typo, not a request for a batch.

    A COMMA BETWEEN DIGITS IS A THOUSANDS SEPARATOR, NOT A DELIMITER, and that
    is the whole of `LIST_SEPARATOR`. US patent numbers are written with one —
    `RE47,533`, `D900,000`, `11,000,000` — so a plain `split(",")` turned one
    patent citation into two names and checked the register for marks reading
    "533". Every other comma still separates: `aim, icq` splits on the space
    that follows, and `1,000 Islands, Nike` keeps the number whole and splits
    on the second comma.

    A SPACE IS WHAT DISAMBIGUATES the one genuinely ambiguous case. Two serial
    numbers written `12345678,87654321` read as one term, because that is
    indistinguishable from a badly formatted number; written with the space
    anybody would actually type, they are two.

    AND A LINE BREAK NEEDS NONE OF THAT ARITHMETIC. One name per line is how a
    list arrives out of a spreadsheet, a note or a message, and no company name
    contains a newline — so it separates unconditionally where the comma has to
    earn it. What it protects is the multi-word name: `Ask jeeves` on its own
    line is one term, where the same list flattened to spaces cannot be told
    from `Excite Delicious`.
  */
  if (HAS_SEPARATOR.test(text)) {
    const terms = rejoinLegalForms(
      text
        .split(LIST_SEPARATOR)
        .map((term) => term.trim())
        .filter(Boolean),
    );
    if (terms.length > 1) {
      const taken = terms.slice(0, MAX_LIST_TERMS);
      return {
        kind: "list",
        query: taken[0] ?? "",
        terms: taken,
        reading:
          terms.length > MAX_LIST_TERMS
            ? `Read as ${MAX_LIST_TERMS} names to check against the register — the first of ${terms.length}. Each one is a search of its own, so the rest are left out rather than run.`
            : `Read as ${terms.length} names, each checked against the register on its own.`,
        raw,
      };
    }
  }

  /*
   * A NAME WITH A REGISTER NAMED AFTER IT.
   *
   * Handled as an ordinary `entity` with the qualifier stripped rather than as
   * a kind of its own, because that is exactly what it is — the search that
   * should run is the search for the name. A new kind would be a fifth branch
   * every downstream check has to learn about, and this codebase has paid for
   * that twice already.
   *
   * The reading says what was removed and why, `raw` keeps what was typed, and
   * the screen still offers "search what I typed instead" — the same contract
   * every other reinterpretation here honours.
   */
  const asset = readAssetIntent(text);
  if (asset) {
    return {
      kind: "entity",
      query: asset.term,
      terms: [asset.term],
      asset: asset.asset,
      ...(asset.patentKind ? { patentKind: asset.patentKind } : {}),
      reading:
        asset.asset === "patent"
          ? `Read as a request for ${asset.patentKind ?? ""}${asset.patentKind ? " " : ""}patents. Searching for “${asset.term}” — the company recorded as holding it, and patent titles.`
          : `Read as a request for trademarks. Searching the register for “${asset.term}”.`,
      raw,
    };
  }

  /*
    A LEGAL FORM SETTLES WHAT EVERY OTHER NAME LEAVES OPEN.

    "Helion Energy Inc." is a COMPANY, and nothing else it could be. Bird read
    it as an ordinary term, led with the mark landscape, and announced "No US
    mark has this name" — correct, and the answer to a question nobody asked,
    with the company sitting in a candidate card below it holding 30 patent
    applications and 4 trademark records.

    The kind stays `entity`, like the register qualifier above and for the same
    reason: the search that runs IS the search for the name. What this changes
    is which half of the screen leads.
  */
  if (namesOrganisation(text)) {
    return {
      kind: "entity",
      query: text,
      terms: [text],
      organisation: true,
      reading: `Read as a company name. Looking for the company on the register rather than for a mark reading “${text}”.`,
      raw,
    };
  }

  return {
    kind: "entity",
    query: text,
    terms: [text],
    reading: "",
    raw,
  };
}

/**
 * Whether mark-text suggestions make sense for what is in the box.
 *
 * Only a plain name. A dropdown of marks over a half-typed web address is noise
 * at best — and it was worse than that: a URL matched marks whose own text
 * contains "https", so pasting an Instagram link produced a list of unrelated
 * abandoned applications sitting on top of the sentence explaining that prop
 * could not read the link. The scheme test catches an address MID-TYPING, which
 * `readIntent` cannot classify as a URL yet because it has no domain.
 */
export function suggestable(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return false;

  const intent = readIntent(trimmed);
  /*
   * AND NOT WHEN THE INPUT WAS REINTERPRETED, which is the same rule this
   * function already applied to a URL, arriving from a new direction.
   *
   * "iPod design patents" is read as a search for "iPod", and the sentence
   * saying so is printed under the box — under the dropdown, which is
   * absolutely positioned and covers it. That is exactly the failure the URL
   * case is documented against: a list of marks sitting on top of the one
   * sentence explaining why the results are about something else. It would also
   * be asking the index to suggest marks matching "iPod design patents", which
   * is the same category error the reinterpretation exists to remove.
   *
   * So the rule is one rule: suggestions only when prop takes the text AS GIVEN.
   */
  return intent.kind === "entity" && intent.query === trimmed;
}

/**
 * Which registers an input is asking about.
 *
 * Pure and derived from the reading `start()` already has, so recording it
 * costs a field and no new judgement — the same argument `prop_events` makes
 * for storing the intent kind.
 */
export function searchSubject(intent: SearchIntent): SearchSubject {
  if (intent.kind === "list") return "check";
  // A patent number is a record lookup, exactly like a serial.
  if (intent.kind === "serial" || intent.kind === "patent") return "record";
  if (intent.asset === "patent") return "patents";
  if (intent.asset === "trademark") return "marks";
  return "both";
}
