/**
 * The landscape of marks reading a term — what "is this name taken?" actually
 * looks like as register data.
 *
 * WHY THIS EXISTS. Typing a brand into prop resolved it as a COMPANY. For
 * "Pixate" that produced a list headed "Which entity should prop research?" and
 * offering Pixate, Inc., Pixatel Systems, and eighteen more including Pirate
 * Mike's, Captain Sundae and AMPLIFY SNACK BRANDS — each captioned "appears on
 * US register records matching Pixate". Somebody weighing up a name does not
 * want a list of companies. They want the marks themselves, their statuses, and
 * whether the live ones sit in their class.
 *
 * THE CAPTION WAS ALSO FALSE, WHICH IS THE MORE SERIOUS HALF. Markbase's
 * `/search?q=` is a FUZZY match. Measured on the live index for "pixate": the
 * first four hits are PIXATE, PIXATE FREESTYLE, PIXATEL and PIXATELL, and it
 * then drifts through PIRATE, PILATES, PIATEK and PILATEA. By page three every
 * row is a pirate-themed snack brand, and `total_hits` reports 1000 — the
 * saturation value, not a count. Captain Sundae owns PIRATE'S BOOTY. Nothing of
 * theirs matches "Pixate", and prop said it did.
 *
 * So the rule below is not a nicety. It is what makes the sentence on screen
 * true, and what was excluded is reported rather than dropped in silence — the
 * same standard the owner-key filter already meets in `markbase.server.ts`.
 *
 * WHAT THIS IS NOT. It is not a clearance opinion, and it must never become
 * one. It counts what the register records. Whether a live mark actually bars a
 * new one turns on goods, channels and mark strength under a multi-factor legal
 * test — § Out of scope, and the screen says so.
 */
import type { IpAsset, StatusBucket } from "@/domain/types";
import { normalizeOwnerName } from "./normalize";

/** One mark in the landscape, flattened for display and counting. */
export interface LandscapeMark {
  assetId: string;
  /** The mark text as the register records it. */
  text: string;
  owner: string | undefined;
  status: StatusBucket;
  /** Status wording the register itself used, kept beside the bucket. */
  nativeStatus: string | undefined;
  niceClasses: string[];
  filingYear: number | undefined;
  /**
   * The filing date as the register publishes it, `YYYY-MM-DD`.
   *
   * `filingYear` alone is what the count and the year axis need, and carrying
   * only that is what forced the Filter's date bounds to be YEAR inputs — which on
   * a phone raises a numeric keypad rather than the date picker anybody
   * expects. The precision was never missing from the record; it was dropped
   * here on the way in.
   */
  filingDate: string | undefined;
  serialNumber: string | undefined;
}

/** How a mark's text answers to the term. Ordered strongest first. */
export type TermMatch = "exact" | "contains" | "prefix";

export interface MarkLandscape {
  term: string;
  marks: LandscapeMark[];
  /** Counted over `marks`, and these four sum to `marks.length` exactly. */
  status: Record<StatusBucket, number>;
  /** Live rights: active plus pending. The figure a reader actually weighs. */
  live: number;
  byMatch: Record<TermMatch, number>;
  /** Nice classes present, most crowded first. A mark in three classes counts in each. */
  classes: { code: string; marks: number }[];
  owners: { name: string; marks: number }[];
  /** Filing years present, oldest first. Marks with no filing date are absent. */
  years: { year: number; marks: number }[];
  /**
   * Retrieved by the index and NOT counted, because the text does not answer to
   * the term. Reported because an unexplained gap between "the index returned
   * 200" and "prop counted 4" is exactly the kind of silence this codebase
   * keeps having to fix.
   */
  excluded: number;
  /**
   * The excluded marks themselves, capped — not just their names.
   *
   * THEY WERE A LIST OF STRINGS IN GREY 11px, AND THAT WAS THE MISTAKE. For
   * "Pixate" the index also returns PIRATE MIKE'S, which is REGISTERED and
   * live. Whether it is close enough to matter is a judgement prop refuses to
   * make — but a reader weighing the name has to be able to see it and its
   * status, and a footnote of bare words hid exactly the thing they would want
   * to weigh. prop still does not count them; it shows them and says why.
   */
  nearMisses: LandscapeMark[];
  /**
   * Marks that READ the term but are not exactly it, dropped by a narrowing.
   *
   * ABSENT ON AN ORDINARY LANDSCAPE, where every match is counted and there is
   * nothing to report. `narrowToExact` sets it, and it sits OUTSIDE the count
   * exactly as `excluded` does — `status` still sums to `marks.length` — so the
   * reconciliation invariant is untouched and the sentence has the one figure
   * it needs to explain the gap.
   *
   * It is a different fact from `excluded`, and merging them would be a lie in
   * both directions: an excluded row does not read the term at all, and one
   * counted here does.
   */
  wider?: number | undefined;
}

/**
 * A landscape with what the retrieval itself could and could not do.
 *
 * Lives here rather than beside the request so a component can name it:
 * `server-only.test.ts` rejects even an `import type` reaching into a
 * `.server` file, and the boundary is worth more than the convenience.
 */
export interface LandscapeResult extends MarkLandscape {
  /** True when the page cap stopped the walk while matches were still arriving. */
  truncated: boolean;
  /** Rows the index returned across every page walked. The denominator. */
  retrieved: number;
}

/**
 * An EU landscape: the same shape, plus the two things EUIPO can say and
 * Markbase cannot.
 *
 * Here for the same reason `LandscapeResult` is — a component has to be able
 * to name it, and `server-only.test.ts` rejects even an `import type` reaching
 * into a `.server` file. The boundary is worth more than the convenience.
 *
 * `total` is the REGISTER'S OWN COUNT, which the US path has never had:
 * Markbase's `total_hits` saturates at exactly 1000, so a US landscape can
 * state what it counted and where it stopped but never how many exist. Here
 * both are knowable, and `truncated` is a fact rather than an inference.
 *
 * `unattributed` is the rows EUIPO returned with no applicant name, which
 * under client credentials is usually MOST of them — the caller is anonymous
 * and EUIPO may hide parts of a record. Those rows are kept and counted rather
 * than dropped, because the mark exists and its status is reliable; only its
 * owner is withheld. Reporting the number is what stops an empty owner column
 * reading as "nobody owns these".
 */
export interface EuLandscapeResult extends LandscapeResult {
  /** EUIPO's own total for the query, when the response carried one. */
  total: number | undefined;
  /** Rows retrieved with no applicant name. This is the ordinary case. */
  unattributed: number;
}

/**
 * Near-misses kept for display. Enough to see the shape of what was excluded
 * without turning a refusal to count into a second, longer list.
 */
export const NEAR_MISS_LIMIT = 12;

/** Letters and digits only, lowercased. Punctuation and spacing are noise here. */
const fold = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The shortest run of a term still treated as the term, truncated.
 *
 * PIXA is PIXATE cut short and the register really does hold spellings like
 * that, so the allowance is worth having. It applies to the LAST word only:
 * everything before it must be there in full.
 */
const MIN = 3;

/**
 * Whether a mark's text answers to the term, and how.
 *
 * THE RULE, STATED SO IT CAN BE ARGUED WITH. A term is a PHRASE. A mark counts
 * when a run of its words spells the term — punctuation and spacing ignored —
 * with two allowances at the ends: the run may continue past the term
 * (PIXATEL from PIXATE, HEY YOU NEVER KNOWING from HEY YOU NEVER KNOW), and
 * the term's FINAL word may be cut short by anything that leaves at least
 * three characters (PIXA, MEDIA TEMPL). Every word before the last must be
 * present in full.
 *
 * IT USED TO MATCH WORD BY WORD, AND FOR A MULTI-WORD TERM THAT WAS A DISASTER.
 * The old rule counted a mark when "the term begins with one of its words" —
 * intended as the truncation allowance above, and correct while a term was one
 * word. Searching "Hey you never know" made `hey` a prefix of the term, so
 * EVERY mark containing the word HEY counted: HEY CAVIAR, HEY SNAXY, HEY BUDDY,
 * HEY CHAMP, HEY! YOU LIKE BARBECUE SAUCE?. Measured live, the screen read
 * "120 US marks read this name. 57 are live." The true answer is two — both
 * NEW YORK STATE LOTTERY marks reading HEY, YOU NEVER KNOW, both cancelled —
 * and they were sitting at the top of page one the whole time.
 *
 * That is this module's own founding failure arriving from a new direction: a
 * sentence on screen making a claim about the register that the register does
 * not support. `MIN` bounding the LAST word is what keeps the allowance from
 * becoming "shares an opening": HEY YOU is not HEY YOU NEVER KNOW, and it is
 * reported as a near-miss rather than counted.
 *
 * It is deliberately a STRING rule and not a similarity model. Whether PIRATE
 * is confusable with PIXATE is a legal judgement on evidence prop does not
 * hold, and a product that quietly folded phonetic neighbours into a count
 * would be publishing that judgement as a number. prop counts what it can
 * define and names the rule on screen; the neighbours the index also returned
 * are reported as excluded, so a reader who wants to weigh them can.
 */
export function matchTerm(text: string, term: string): TermMatch | undefined {
  const termWords = fold(term).split(" ").filter(Boolean);
  const words = fold(text).split(" ").filter(Boolean);
  if (termWords.length === 0 || words.length === 0) return undefined;

  /*
    Compared without the spaces, so the register's punctuation cannot decide
    the answer: "BUC-EE'S" folds to three words and `buc-ees.com` derives two,
    and both spell `bucees`. Word BOUNDARIES are still respected — a run is
    built out of whole words — so this is not a substring search.
  */
  const needle = termWords.join("");
  const lastWord = termWords[termWords.length - 1] ?? "";
  const shortest = Math.max(MIN, needle.length - lastWord.length + MIN);

  const RANK: Record<TermMatch, number> = { exact: 0, contains: 1, prefix: 2 };
  let best: TermMatch | undefined;
  const keep = (match: TermMatch) => {
    if (!best || RANK[match] < RANK[best]) best = match;
  };

  for (let i = 0; i < words.length; i += 1) {
    let run = "";
    let end = i;
    while (end < words.length && run.length < needle.length) {
      run += words[end];
      end += 1;
    }

    if (run === needle) {
      // Spans the whole text, or sits inside a longer mark.
      keep(i === 0 && end === words.length ? "exact" : "contains");
    } else if (run.length > needle.length) {
      if (needle.length >= MIN && run.startsWith(needle)) keep("prefix");
    } else if (run.length >= shortest && needle.startsWith(run)) {
      // Ran out of words before spelling the term: the final word is cut short.
      keep("prefix");
    }

    if (best === "exact") break;
  }

  return best;
}

/**
 * Live before dead, and "we could not tell" between them.
 *
 * Used for the counted marks and the near-misses alike: a registered mark is
 * what a reader weighing a name has to see first, whichever list it is in.
 */
const LIVE_ORDER: Record<StatusBucket, number> = {
  active: 0,
  pending: 1,
  undetermined: 2,
  inactive: 3,
};

const EMPTY_STATUS: Record<StatusBucket, number> = {
  active: 0,
  pending: 0,
  inactive: 0,
  undetermined: 0,
};

/** Sorts a count map into a list, most first, ties broken by label for stability. */
const rank = <K extends string>(counts: Map<K, number>) =>
  [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

/**
 * Builds the landscape from canonical assets the index returned for a term.
 *
 * Takes ASSETS rather than raw rows so the status already went through
 * `tm-status-codes.ts` and canonicalization — a mark the register calls
 * "Renewed Post Reg." is live, and no keyword rule here would know that.
 */
export function buildLandscape(
  term: string,
  assets: readonly IpAsset[],
  /**
   * The owner as the register writes it, by asset id.
   *
   * Assets carry a normalized owner KEY, which is right for counting and wrong
   * for reading — "7 eleven inc" is not what a person recognises. The display
   * name lives on the source records, so the caller that has them supplies it.
   */
  ownerName: (asset: IpAsset) => string | undefined = () => undefined,
): MarkLandscape {
  const marks: LandscapeMark[] = [];
  const nearMisses: LandscapeMark[] = [];
  const matchOf = new Map<string, TermMatch>();
  let excluded = 0;

  const status = { ...EMPTY_STATUS };
  const byMatch: Record<TermMatch, number> = { exact: 0, contains: 0, prefix: 0 };
  const classes = new Map<string, number>();
  /*
    KEYED ON THE NORMALIZED OWNER, SPELLED THE WAY THE REGISTER DOES.
    Keyed on the raw string, "APPLE INC." and "Apple Inc." were two owners of
    one company — measured on IPOD, 16 marks and 8, so the largest holder of
    the word appeared twice and neither row said how much it actually held.
    That is invariant 5 and the oldest premise in this product: the register
    genuinely carries a company under several spellings, and collapsing them is
    the whole reason `normalizeOwnerName` exists. The first-seen native
    spelling survives, per invariant 6.
  */
  const owners = new Map<string, { name: string; marks: number }>();
  const years = new Map<number, number>();

  for (const asset of assets) {
    const text = (asset.title ?? "").trim();
    const match = text ? matchTerm(text, term) : undefined;

    const filingYear = asset.filingYear;
    const owner = ownerName(asset)?.trim() || undefined;
    const row: LandscapeMark = {
      assetId: asset.id,
      text,
      owner,
      status: asset.statusBucket,
      nativeStatus: asset.nativeStatuses[0]?.value,
      niceClasses: asset.niceClasses ?? [],
      filingYear,
      filingDate: asset.filingDate,
      serialNumber: asset.applicationNumber,
    };

    if (!match) {
      excluded += 1;
      // Live ones first: a registered near-miss is the one a reader most needs
      // to see, and the index returns them in its own fuzzy order.
      if (text && nearMisses.length < NEAR_MISS_LIMIT) nearMisses.push(row);
      continue;
    }

    marks.push(row);
    matchOf.set(asset.id, match);

    status[asset.statusBucket] += 1;
    byMatch[match] += 1;
    if (owner) {
      const key = normalizeOwnerName(owner) || owner;
      const seen = owners.get(key);
      if (seen) seen.marks += 1;
      else owners.set(key, { name: owner, marks: 1 });
    }
    // A mark filed in three classes is one mark in each of them, so these
    // deliberately do NOT sum to the mark count — the screen says so.
    for (const code of asset.niceClasses ?? []) {
      classes.set(code, (classes.get(code) ?? 0) + 1);
    }
    if (filingYear !== undefined) {
      years.set(filingYear, (years.get(filingYear) ?? 0) + 1);
    }
  }

  /*
    Strongest match first, then live before dead, then newest — the order a
    reader weighing a name would put them in themselves.

    The match is carried from the loop above rather than recomputed inside the
    comparator, which called `matchTerm` twice per comparison — O(n log n)
    string walks to re-derive a value the row already produced once.
  */
  const WEIGHT: Record<TermMatch, number> = { exact: 0, contains: 1, prefix: 2 };
  marks.sort(
    (a, b) =>
      WEIGHT[matchOf.get(a.assetId) ?? "prefix"] - WEIGHT[matchOf.get(b.assetId) ?? "prefix"] ||
      LIVE_ORDER[a.status] - LIVE_ORDER[b.status] ||
      (b.filingYear ?? 0) - (a.filingYear ?? 0) ||
      a.text.localeCompare(b.text),
  );

  return {
    term: term.trim(),
    marks,
    status,
    live: status.active + status.pending,
    byMatch,
    classes: rank(classes).map(([code, count]) => ({ code, marks: count })),
    owners: [...owners.values()].sort((a, b) => b.marks - a.marks || a.name.localeCompare(b.name)),
    years: [...years].sort((a, b) => a[0] - b[0]).map(([year, count]) => ({ year, marks: count })),
    excluded,
    nearMisses: [...nearMisses].sort((a, b) => LIVE_ORDER[a.status] - LIVE_ORDER[b.status]),
  };
}

/**
 * The same landscape counting ONLY the marks that are exactly the term.
 *
 * A BULK CHECK ASKS A NARROWER QUESTION THAN A SINGLE SEARCH, and answering it
 * with the wide count buries the answer. Measured on a real list: "Fark"
 * returns 60 US marks reading the word — FARKLE, FARKO, FARK OFF — of which
 * ONE is the name itself. Somebody who pasted seventeen brand names is asking
 * "is this name taken", once per line, and 60 is the answer to a question they
 * did not ask; on eight panels at once it is eight wrong headlines.
 *
 * IT IS A NARROWING, NOT A SECOND OPINION. `matchTerm` still decides what
 * "exactly this name" means — the same grading the count already used, so
 * INSTAGRAM is exact for "Instagram" and INSTAGRAM DIRECT is not, and BUC-EE'S
 * is exact for `buc-ees.com` because both fold to `bucees`. Nothing here holds
 * its own idea of a match; invariant 5, arriving at a filter.
 *
 * WHAT IT DROPS IS COUNTED AND SAID OUT LOUD. `wider` rides back on the
 * landscape and both sentences name it, because "1 US mark is exactly this
 * name" above a link reading "see all 60" is a contradiction on one screen —
 * the gap between two figures is the thing this codebase keeps having to
 * explain, and it explains it here rather than leaving a reader to find it.
 *
 * `excluded` and `nearMisses` are carried through UNCHANGED. They describe the
 * index's own fuzzy tail, which the narrowing did not touch.
 *
 * GENERIC, so a `LandscapeResult` narrows to a `LandscapeResult`. `truncated`
 * and `retrieved` are facts about the RETRIEVAL, and a narrowing downstream of
 * it neither changes them nor may drop them — a panel that stopped saying
 * where the walk stopped would be reporting a capped answer as a whole one.
 */
export function narrowToExact<T extends MarkLandscape>(landscape: T): T {
  const marks = landscape.marks.filter((mark) => matchTerm(mark.text, landscape.term) === "exact");
  const wider = landscape.marks.length - marks.length;
  if (wider === 0) return landscape;

  const status = { ...EMPTY_STATUS };
  const classes = new Map<string, number>();
  const owners = new Map<string, { name: string; marks: number }>();
  const years = new Map<number, number>();

  for (const mark of marks) {
    status[mark.status] += 1;
    if (mark.owner) {
      // Keyed the way `buildLandscape` keys it, first spelling surviving.
      const key = normalizeOwnerName(mark.owner) || mark.owner;
      const seen = owners.get(key);
      if (seen) seen.marks += 1;
      else owners.set(key, { name: mark.owner, marks: 1 });
    }
    for (const code of mark.niceClasses) classes.set(code, (classes.get(code) ?? 0) + 1);
    if (mark.filingYear !== undefined) {
      years.set(mark.filingYear, (years.get(mark.filingYear) ?? 0) + 1);
    }
  }

  return {
    ...landscape,
    marks,
    status,
    live: status.active + status.pending,
    byMatch: { exact: marks.length, contains: 0, prefix: 0 },
    classes: rank(classes).map(([code, count]) => ({ code, marks: count })),
    owners: [...owners.values()].sort((a, b) => b.marks - a.marks || a.name.localeCompare(b.name)),
    years: [...years].sort((a, b) => a[0] - b[0]).map(([year, count]) => ({ year, marks: count })),
    wider,
  };
}

/**
 * The two lines the screen leads with.
 *
 * Split from `describeLandscape` because the redesign makes them the headline
 * rather than a caption, and they are the only figures a reader acts on: how
 * many marks read the name, and how many of them are alive. Composed here
 * rather than in the component so the claim and the arithmetic stay together —
 * a screen stating a rule the code does not follow is the failure this whole
 * module exists to correct.
 *
 * The second line deliberately never says "available" or "free". It reports a
 * count of live rights and stops; `describeLandscape` carries the caveat that
 * makes the difference explicit.
 */
/**
 * How a register is spoken about, so one arithmetic can serve two of them.
 *
 * THE WORDS DIFFER WHERE THE REGISTERS GENUINELY DIFFER, and nowhere else.
 * Every count, every bucket and every match rule stays shared — `matchTerm`
 * decides what "reads this name" means once, for every jurisdiction. What
 * changes is the three things that would be FALSE if copied across:
 *
 * - the adjective, because a US mark and an EU mark are two different rights
 *   and invariant 4 says they are linked, never merged;
 * - what the search source is called, because Markbase is a third-party index
 *   whose search is fuzzy and EUIPO is the register itself answering a
 *   substring query — "the index returned near-misses" would be a lie about
 *   the EU side;
 * - what a zero does NOT mean, which is the sentence that keeps a count from
 *   reading as a clearance opinion. In the US that is unregistered and
 *   common-law rights. In the EU it is national registers: an EU mark is ONE
 *   right covering 27 member states, so a mark registered in France alone
 *   sits at INPI and never appears here at all.
 */
export interface RegisterVoice {
  /** The adjective before "mark" — "US", "EU". */
  short: string;
  /** What answered the query, in prose. */
  source: string;
  /** How that source's over-fetching is described. */
  looseness: string;
  /** Why a zero is not a finding that the name is free. */
  caveat: string;
}

export const US_REGISTER: RegisterVoice = {
  short: "US",
  source: "the index",
  looseness: "its search is fuzzy",
  caveat: "unregistered and common-law rights do not appear here",
};

export const EU_REGISTER: RegisterVoice = {
  short: "EU",
  source: "the register",
  looseness: "it matches on any part of a mark",
  caveat:
    "an EU trade mark is one right covering 27 member states, so a mark registered in a single country sits at that national office and does not appear here",
};

export function verdictLines(
  landscape: MarkLandscape,
  voice: RegisterVoice = US_REGISTER,
): { count: string; live: string } {
  const { marks, live } = landscape;
  /*
    A NARROWED LANDSCAPE SAYS "EXACTLY", BECAUSE IT MEANS SOMETHING NARROWER.
    "60 US marks have this name" and "1 US mark is exactly this name" are
    different claims about the same register, and a reader has to be able to
    tell which one they are reading — most of all when the link underneath
    offers to show all sixty.
  */
  const wider = landscape.wider ?? 0;

  /*
    "Nothing was found in the index" was the second line here, and a strict
    phrase rule makes it a lie a reader can see through: the index usually DID
    return marks, they simply do not read the term, and twelve of them are
    listed further down the same screen. It now says what actually happened.
  */
  if (marks.length === 0) {
    /*
      AND A NARROWING IS NOT AN EMPTY REGISTER. With the wider matches dropped,
      "the index returned near-misses, uncounted" would report the fuzzy tail
      and stay silent about the marks that DO read the name — which is the more
      decision-relevant of the two and the one the reader can see on the link
      below.
    */
    if (wider > 0) {
      return {
        count: `No ${voice.short} mark is exactly this name.`,
        live: `${String(wider)} read${wider === 1 ? "s" : ""} it inside a longer mark.`,
      };
    }
    return {
      count: `No ${voice.short} mark has this name.`,
      live:
        landscape.excluded > 0
          ? `${voice.source[0]?.toUpperCase() ?? ""}${voice.source.slice(1)} returned ${String(landscape.excluded)} near${landscape.excluded === 1 ? "-miss" : "-misses"}, uncounted.`
          : "Nothing was returned for it.",
    };
  }

  const plural =
    wider > 0
      ? `${marks.length === 1 ? "mark is" : "marks are"} exactly`
      : `${marks.length === 1 ? "mark has" : "marks have"}`;
  return {
    count: `${String(marks.length)} ${voice.short} ${plural} this name.`,
    live:
      live === 0
        ? "None of them are live."
        : live === marks.length
          ? marks.length === 1
            ? "It is live."
            : "All of them are live."
          : `${String(live)} ${live === 1 ? "is" : "are"} live.`,
  };
}

/**
 * HOW CLOSELY A MARK ANSWERS TO A TERM, AS A SORTABLE NUMBER.
 *
 * `matchTerm` already grades every match — `exact` when a run of words spells
 * the term AND spans the whole mark, `contains` when the term sits inside a
 * longer one, `prefix` when the mark carries the term and runs on. That grading
 * was internal to the count; this exposes it so a screen can ORDER by it.
 *
 * INSTAGRAM is exact for "Instagram"; INSTAGRAM DIRECT is not. BUC-EE'S is
 * exact for `buc-ees.com`, because both fold to `bucees` — the register's
 * punctuation does not decide the answer, which is the rule `matchTerm`
 * already holds and this must not get a second opinion about.
 *
 * A mark that answers to the term not at all sorts LAST rather than being
 * dropped: this is an ordering, and an ordering that removes rows is a filter
 * wearing the wrong name. The screen that uses it says how many were exact, so
 * a reader can tell the difference between "sorted, and two are exact" and
 * "sorted, and none is".
 */
export function termMatchRank(text: string, term: string): number {
  const match = matchTerm(text, term);
  if (!match) return 3;
  return match === "exact" ? 0 : match === "contains" ? 1 : 2;
}

/**
 * The sentence describing what was counted and what was not.
 *
 * Composed here rather than in the component so the claim and the arithmetic
 * live together — a screen that states a rule the code does not follow is the
 * failure this whole module exists to correct.
 */
export function describeLandscape(
  landscape: MarkLandscape,
  voice: RegisterVoice = US_REGISTER,
): string {
  const { marks, live, excluded, term } = landscape;
  const wider = landscape.wider ?? 0;

  /*
    THE NARROWING IS NAMED BEFORE THE INDEX'S OWN TAIL IS. Both are reasons a
    figure on this panel is smaller than one further down the page, and only
    one of them is about marks that genuinely read the name — so that is the
    clause a reader gets first, and the fuzzy tail follows it.
  */
  const narrowed =
    wider > 0
      ? ` Only marks that are exactly “${term}” are counted here; ${String(wider)} more read${wider === 1 ? "s" : ""} it inside a longer name.`
      : "";

  if (marks.length === 0 && wider > 0) {
    return `No ${voice.short} mark reading exactly “${term}” was found.${narrowed} That is a search result, not a finding that the name is free: ${voice.caveat}.`;
  }

  if (marks.length === 0) {
    /*
      The excluded count belongs here too. A screen that says "no mark reads
      this name" above a list of twelve marks owes the reader the sentence
      explaining why those twelve are not the answer — otherwise the list looks
      like the count contradicting itself.
    */
    const fuzzy =
      excluded > 0
        ? ` ${voice.source[0]?.toUpperCase() ?? ""}${voice.source.slice(1)} returned ${String(excluded)} mark${excluded === 1 ? "" : "s"} for the query — ${voice.looseness} — but ${excluded === 1 ? "its text does" : "their text does"} not read “${term}”, so Bird does not count ${excluded === 1 ? "it" : "them"}.`
        : "";
    return `No ${voice.short} mark reading “${term}” was found in ${voice.source}.${fuzzy} That is a search result, not a finding that the name is free: ${voice.caveat}.`;
  }

  const counted = `${String(marks.length)} ${voice.short} mark${marks.length === 1 ? "" : "s"} reading ${wider > 0 ? "exactly " : ""}“${term}”`;
  const liveText =
    live === 0
      ? "none of them live"
      : `${String(live)} of them live (registered or still in prosecution)`;
  const dropped =
    excluded > 0
      ? ` ${voice.source[0]?.toUpperCase() ?? ""}${voice.source.slice(1)} also returned ${String(excluded)} mark${excluded === 1 ? "" : "s"} whose text does not contain “${term}” — ${voice.looseness} — and Bird does not count ${excluded === 1 ? "it" : "them"}.`
      : "";

  return `${counted}, ${liveText}.${narrowed}${dropped}`;
}
