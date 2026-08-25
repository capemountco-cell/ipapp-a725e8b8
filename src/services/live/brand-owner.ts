/**
 * Which company the register records as owning a BRAND — pure, and derived
 * from the landscape prop is already showing.
 *
 * WHY THIS EXISTS. "iPod design patents" is answerable, and prop's first answer
 * was that it is not. A title search finds SUBJECTS, and a US design patent is
 * titled by the article rather than the product (37 CFR 1.153), so Apple's iPod
 * design patents are called "Electronic device" and contain the word nowhere.
 * The panel said exactly that, pointed at the company list, and left the reader
 * to make the connection by hand.
 *
 * THE CONNECTION IS A RECORD, NOT A RECOLLECTION. The US trademark register
 * says APPLE INC. owns the marks reading IPOD. A model asked "who makes the
 * iPod" reaches the same answer from memory, which is the failure the logo
 * prompt and the portfolio prompt each forbid by name: it stops reading the
 * evidence, and it fails silently for exactly the unknown brands this is worth
 * having for. Here every step of the chain cites a filing.
 *
 * IT READS THE LANDSCAPE, NOT THE INDEX, and that is what keeps it honest.
 * `MarkLandscape.owners` is already counted over the marks that pass
 * `matchTerm` across the whole paged walk — so the denominator is the number
 * printed on the panel a few hundred pixels below, the fuzzy tail is already
 * excluded, and this costs no request at all. Going back to `/search` would
 * have given a share of one page and called it a share of the register.
 *
 * WHAT IT REFUSES TO DO. Invariant 8 — unrelated entities are never combined,
 * and prop does not decide which company a word means. "Spots" and "Halcyon"
 * each reach a dozen unrelated businesses. So this names a leading owner only
 * when one DOMINATES, states the count it is leading on, and hands everything
 * else to entity resolution. Where nothing dominates it names nobody, and the
 * screen falls back to the candidate list.
 */

/** One company, and how much of the term's landscape is theirs. */
export interface BrandOwner {
  /** The register's own spelling. */
  name: string;
  /** Marks reading the term that this owner is recorded on. */
  marks: number;
}

export interface BrandOwnerReading {
  /**
   * The owner to act on, when one dominates. Absent is a real answer — the
   * register does not point at a single company and prop may not pick one.
   */
  leading?: BrandOwner | undefined;
  /** Marks reading the term, across every owner. The denominator. */
  matched: number;
  /** The runner-up, when there is one. Held so a screen can say why it stopped. */
  runnerUp?: BrandOwner | undefined;
}

/**
 * What "the register points at one company" means, measured.
 *
 * A MAJORITY OF ALL MATCHING MARKS IS THE WRONG BAR, and measuring it is what
 * showed why. 54 US marks read IPOD, held by about twenty parties; Apple holds
 * 24 of them and the next largest holder has 2. A majority rule abstains there
 * — 44% — on a word where the register could hardly be pointing harder. Long
 * fragmented tails are normal for a word anyone would search.
 *
 * So two conditions, each meaning something on its own:
 *
 * `MARGIN` — the leader must be CLEAR OF THE FIELD, not merely first. Apple is
 * 12x its runner-up; "Spots" leads 2 marks to 1, which is a coin toss wearing a
 * rank, and exactly the case invariant 8 says to hand over rather than settle.
 *
 * `FLOOR` — the leader must be a SUBSTANTIAL part of the word's register
 * presence. Without it, 3 marks against a tail of singletons would "dominate" a
 * word no one holds.
 *
 * Both numbers are judgement, and neither is hidden: `describeBrandOwner`
 * always prints the two counts it acted on, so a reader who disagrees can see
 * the evidence rather than the threshold.
 */
export const MARGIN = 3;
export const FLOOR = 0.25;

/**
 * The one owner prop will act on, or none.
 *
 * The owners arrive already collapsed onto one row per company — the landscape
 * groups them on the normalized owner key, because the register really does
 * carry "APPLE INC." and "Apple Inc." as separate strings and counting them
 * apart halved the holder of the word.
 */
export function readBrandOwner(landscape: {
  owners: { name: string; marks: number }[];
  marks: { length: number };
}): BrandOwnerReading {
  const matched = landscape.marks.length;
  const [first, second] = landscape.owners;

  const reading: BrandOwnerReading = { matched, ...(second ? { runnerUp: second } : {}) };
  if (!first || matched === 0) return reading;
  if (first.marks / matched < FLOOR) return reading;
  // A sole owner has no field to be clear of; anyone else must be MARGIN times
  // the runner-up. `>=` rather than `>` so an exact 3x qualifies.
  if (second && first.marks < second.marks * MARGIN) return reading;

  return { ...reading, leading: first };
}

/**
 * The sentence a screen prints above the patents, in prop's own words.
 *
 * IT NAMES THE EVIDENCE, because this is the one place prop follows a link
 * between two registers on the reader's behalf. "Apple's iPod patents" is a
 * claim; "recorded as owner on 8 of the 10 US marks reading IPOD" is a count
 * they can check against the landscape on the same screen — and every figure
 * in it is one already on that panel.
 */
export function describeBrandOwner(reading: BrandOwnerReading, term: string): string | undefined {
  const owner = reading.leading;
  if (!owner) return undefined;

  const of =
    owner.marks === reading.matched
      ? `the ${String(reading.matched)} US mark${reading.matched === 1 ? "" : "s"}`
      : `${String(owner.marks)} of the ${String(reading.matched)} US marks`;

  return `${owner.name} is recorded as owner on ${of} reading “${term}”.`;
}

/* ---------- whose patent is it ---------- */

/**
 * Splits retrieved patent rows into the brand owner's and everyone else's.
 *
 * WHY THIS IS THE FIX AND A MODEL IS NOT. Searching patent TITLES for "iPod"
 * returns 42 US applications, and the first one on screen was MODALITY, LLC's
 * "System and method for linking and managing audio, image, and text data on an
 * iPod". That is a real record and a correct hit — it is simply not what
 * somebody typing "iPod patents" meant, and the thing that says so was already
 * on the page: the trademark register records APPLE INC. as the owner of the
 * marks reading IPOD.
 *
 * So the pool was never the problem. The 42 rows ARE the right pool — every US
 * application whose title carries the word — and they only needed sorting by a
 * fact prop already held. No extra request, no ranking, nothing to disagree
 * with: an applicant either normalizes to the brand owner's key or it does not.
 *
 * THE REST ARE KEPT, NOT HIDDEN. A patent titled IPOD held by somebody else is
 * exactly the kind of record this product exists to surface — it is how you
 * find out a third party is filing around your brand. It moves below the
 * owner's, labelled, rather than being dropped.
 */
export interface OwnerSplit<T> {
  /** Rows whose applicant normalizes to the brand owner's key. */
  held: T[];
  /** Everything else the search returned, in the order it arrived. */
  others: T[];
}

export function splitByRecordedOwner<T extends { applicant: string }>(
  rows: readonly T[],
  ownerName: string | undefined,
  normalize: (value: string) => string,
): OwnerSplit<T> {
  const key = ownerName ? normalize(ownerName) : "";
  if (!key) return { held: [], others: [...rows] };

  const held: T[] = [];
  const others: T[] = [];
  for (const row of rows) {
    (normalize(row.applicant) === key ? held : others).push(row);
  }
  return { held, others };
}
