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
 * Whether a mark's text answers to the term, and how.
 *
 * THE RULE, STATED SO IT CAN BE ARGUED WITH. A mark counts when one of its
 * words IS the term, or begins with it, or the term begins with one of its
 * words. PIXATE, PIXATE FREESTYLE, PIXATEL and PIXATELL all count; PIRATE,
 * PILATES and PIATEK do not.
 *
 * It is deliberately a STRING rule and not a similarity model. Whether PIRATE
 * is confusable with PIXATE is a legal judgement on evidence prop does not
 * hold, and a product that quietly folded phonetic neighbours into a count
 * would be publishing that judgement as a number. prop counts what it can
 * define and names the rule on screen; the neighbours the index also returned
 * are reported as excluded, so a reader who wants to weigh them can.
 */
export function matchTerm(text: string, term: string): TermMatch | undefined {
  const needle = fold(term);
  const hay = fold(text);
  if (!needle || !hay) return undefined;

  if (hay === needle) return "exact";

  const words = hay.split(" ");
  if (words.includes(needle)) return "contains";

  // A word growing out of the term — PIXATEL from PIXATE — or the term growing
  // out of a word. Both are the same neighbourhood; neither is a claim about
  // confusability.
  const MIN = 3;
  if (needle.length >= MIN && words.some((word) => word.startsWith(needle))) return "prefix";
  if (words.some((word) => word.length >= MIN && needle.startsWith(word))) return "prefix";

  return undefined;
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
  let excluded = 0;

  const status = { ...EMPTY_STATUS };
  const byMatch: Record<TermMatch, number> = { exact: 0, contains: 0, prefix: 0 };
  const classes = new Map<string, number>();
  const owners = new Map<string, number>();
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

    status[asset.statusBucket] += 1;
    byMatch[match] += 1;
    if (owner) owners.set(owner, (owners.get(owner) ?? 0) + 1);
    // A mark filed in three classes is one mark in each of them, so these
    // deliberately do NOT sum to the mark count — the screen says so.
    for (const code of asset.niceClasses ?? []) {
      classes.set(code, (classes.get(code) ?? 0) + 1);
    }
    if (filingYear !== undefined) {
      years.set(filingYear, (years.get(filingYear) ?? 0) + 1);
    }
  }

  // Strongest match first, then live before dead, then newest — the order a
  // reader weighing a name would put them in themselves.
  const WEIGHT: Record<TermMatch, number> = { exact: 0, contains: 1, prefix: 2 };
  marks.sort(
    (a, b) =>
      WEIGHT[matchTerm(a.text, term) ?? "prefix"] - WEIGHT[matchTerm(b.text, term) ?? "prefix"] ||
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
    owners: rank(owners).map(([name, count]) => ({ name, marks: count })),
    years: [...years].sort((a, b) => a[0] - b[0]).map(([year, count]) => ({ year, marks: count })),
    excluded,
    nearMisses: [...nearMisses].sort((a, b) => LIVE_ORDER[a.status] - LIVE_ORDER[b.status]),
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
export function verdictLines(landscape: MarkLandscape): { count: string; live: string } {
  const { marks, live } = landscape;

  if (marks.length === 0) {
    return { count: "No US mark reads this name.", live: "Nothing was found in the index." };
  }

  const plural = marks.length === 1 ? "mark reads" : "marks read";
  return {
    count: `${String(marks.length)} US ${plural} this name.`,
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
 * The sentence describing what was counted and what was not.
 *
 * Composed here rather than in the component so the claim and the arithmetic
 * live together — a screen that states a rule the code does not follow is the
 * failure this whole module exists to correct.
 */
export function describeLandscape(landscape: MarkLandscape): string {
  const { marks, live, excluded, term } = landscape;

  if (marks.length === 0) {
    return `No US mark reading “${term}” was found in the index. That is a search result, not a finding that the name is free: unregistered and common-law rights do not appear here.`;
  }

  const counted = `${String(marks.length)} US mark${marks.length === 1 ? "" : "s"} reading “${term}”`;
  const liveText =
    live === 0
      ? "none of them live"
      : `${String(live)} of them live (registered or still in prosecution)`;
  const dropped =
    excluded > 0
      ? ` The index also returned ${String(excluded)} mark${excluded === 1 ? "" : "s"} whose text does not contain “${term}” — its search is fuzzy — and prop does not count ${excluded === 1 ? "it" : "them"}.`
      : "";

  return `${counted}, ${liveText}.${dropped}`;
}
