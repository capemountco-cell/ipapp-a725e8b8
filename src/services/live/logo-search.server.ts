/**
 * Upload a logo, find registered marks that resemble it. Server-only.
 *
 * FOUR STEPS, AND EACH ONE IS SHOWN TO THE READER.
 *
 *   1. A vision model describes the picture in plain English.
 *   2. USPTO's Design Search Code Manual turns those words into codes.
 *   3. prop retrieves a pool of registered marks and keeps the ones sharing a
 *      code.
 *   4. The vision model looks at the uploaded logo beside each candidate's
 *      registered drawing and says what they actually have in common.
 *
 * Step 4 is what makes the result match what a person expects. Shared codes
 * FIND candidates — but a code only says two marks were each catalogued under
 * "small mammals", which is not the same claim as "these look alike". Putting
 * the two pictures side by side is what separates a beaver that resembles a
 * beaver from a beaver merely filed near one.
 *
 * WHAT THIS DOES NOT DO, and the boundary is deliberate. It reports what the
 * marks have in common and shows both drawings. It does not say whether a mark
 * can be registered, whether anyone would be confused, or whether anything
 * infringes. Those turn on goods, trade channels and mark strength under a
 * multi-factor legal test — a lawyer's call, on evidence prop does not hold.
 * Every number here describes appearance, and says so.
 */
import type { IpAsset } from "@/domain/types";
import type { ResolvedElement } from "./design-manual";
import { weighCodes } from "./design-manual";
import type { LogoReading } from "./logo-vision";
import type { UploadedImage, VisualVerdict } from "./logo-vision.server";
import { expandShapeFamily, markDrawingUrl, parseDesignCodes, sharedDesign } from "./design-codes";
import type { MarkbaseRecord } from "./markbase";

/** How much work one upload is allowed to cost. */
export const LOGO_LIMITS = {
  /** Registered marks pulled into the candidate pool. */
  pool: 400,
  /** Pages of the index walked while building it. */
  pages: 8,
  /**
   * Candidates the vision model actually looks at.
   *
   * The expensive step — one request per candidate, each carrying two images.
   * Eight is enough to show a reader the field without turning one upload into
   * a bill nobody agreed to.
   */
  compared: 8,
} as const;

/** Which retrieval axis produced the candidate pool. */
export type PoolBasis = "mark-text" | "nice-class" | "none";

export interface LogoMatch {
  serialNumber: string;
  mark: string | undefined;
  owner: string;
  status: string;
  drawingUrl: string;
  /** Codes this mark carries, dotted. */
  codes: string[];
  /** Codes it shares with the reading, by tier. */
  shared: ReturnType<typeof sharedDesign>;
  /** Design-code agreement, 0–1. How prop FOUND this mark. */
  codeScore: number;
  /**
   * What the two pictures have in common, by eye. Absent when the comparison
   * did not run — never defaulted to zero, which would read as "prop looked
   * and saw no resemblance".
   */
  visual?: VisualVerdict | undefined;
}

export interface LogoSearchResult {
  /** What prop read in the image, in the model's own words. */
  reading: LogoReading;
  /** Each term with the codes USPTO's manual gave it. The audit trail. */
  elements: ResolvedElement[];
  /** The codes those terms produced, most corroborated first. */
  codes: string[];
  matches: LogoMatch[];
  /** Registered marks compared against. The denominator of any claim made. */
  poolSize: number;
  /** Of those, how many carried a design classification at all. */
  poolWithCodes: number;
  /** How the pool was assembled, so the screen can say. */
  basis: PoolBasis;
  /** Nice classes searched, when that was the basis. */
  classes: string[];
  /** Set when the search could not run, saying why in a reader's terms. */
  unavailable?: string;
}

export interface LogoSearchInput {
  image: UploadedImage;
  /**
   * Nice classes to search, if the filer knows them.
   *
   * Optional, and its absence is the main limit on this whole feature: with no
   * class there is no way to bound a pool except the mark's own text, because
   * no public index can be queried by design code. See § retrieval below.
   */
  classes?: string[] | undefined;
}

/** Marks matching the words legible in the logo. The most precise axis there is. */
async function poolByText(
  words: readonly string[],
  signal: AbortSignal | undefined,
): Promise<MarkbaseRecord[]> {
  const { searchMarkRecords } = await import("./markbase.server");
  const out: MarkbaseRecord[] = [];

  for (const word of words.slice(0, 3)) {
    const hits = await searchMarkRecords(word, LOGO_LIMITS.pool, signal).catch(() => []);
    out.push(...hits);
    if (out.length >= LOGO_LIMITS.pool) break;
  }
  return out;
}

/**
 * Marks from the same Nice class.
 *
 * THE HONEST LIMIT OF THIS ENTIRE FEATURE. No public index — not Markbase, not
 * USPTO's own search — accepts a design code as a query parameter. Every
 * spelling was tried; TMSearch sits behind a bot challenge that prop will not
 * work around. So prop cannot ask "which registered marks are classified as
 * beavers?", which is the question this feature would most like to ask.
 *
 * What it can do is retrieve marks from the filer's own class and keep the ones
 * whose codes overlap. That is a sample, not a search: a class holds far more
 * marks than prop retrieves, so a mark it did not pull cannot be found however
 * similar it is. `poolSize` travels out with every result and the screen prints
 * it, because "the closest registered marks" and "the closest of 400 prop
 * looked at" are different claims and only the second is true.
 *
 * Closing this properly needs a design-code index of prop's own, built from
 * USPTO's bulk trademark data — real work, and the honest next step.
 */
async function poolByClass(
  classes: readonly string[],
  signal: AbortSignal | undefined,
): Promise<MarkbaseRecord[]> {
  const { searchClassRecords } = await import("./markbase.server");
  const out: MarkbaseRecord[] = [];

  for (const classCode of classes.slice(0, 2)) {
    const hits = await searchClassRecords(
      classCode,
      LOGO_LIMITS.pool - out.length,
      LOGO_LIMITS.pages,
      signal,
    ).catch(() => []);
    out.push(...hits);
    if (out.length >= LOGO_LIMITS.pool) break;
  }
  return out;
}

export async function searchByLogo(
  input: LogoSearchInput,
  signal?: AbortSignal | undefined,
): Promise<LogoSearchResult | undefined> {
  const { readLogo, compareToMark } = await import("./logo-vision.server");
  const { resolveElements } = await import("./design-manual.server");
  const { resolveTrademarkStatusCode } = await import("./tm-status-codes");

  const { reading } = await readLogo(input.image, signal);
  if (!reading) return undefined;

  const base = {
    reading,
    elements: [] as ResolvedElement[],
    codes: [] as string[],
    matches: [] as LogoMatch[],
    poolSize: 0,
    poolWithCodes: 0,
    basis: "none" as PoolBasis,
    classes: input.classes ?? [],
  } satisfies LogoSearchResult;

  if (!reading.isFigurative) {
    return {
      ...base,
      unavailable:
        "prop read this as text with no pictorial element. Design classification only covers figurative marks, so there is nothing here to compare visually — search the wording instead.",
    };
  }

  /*
   * Step 2: the codes. The model classifies against USPTO's own captured
   * manual and anything absent from it is dropped, so the register's
   * vocabulary is still the only vocabulary. Looking words up in the manual
   * stays as the fallback for a deployment with no vision vendor reachable.
   * See `design-classify.ts` for the measurement that reversed this.
   */
  const { classifyDesign } = await import("./design-classify.server");
  const { classifiedElements } = await import("./design-classify");

  const classified = await classifyDesign(input.image, signal).catch(() => ({ codes: [] }));
  const elements =
    classified.codes.length > 0
      ? classifiedElements(classified.codes)
      : await resolveElements(reading.elements, signal);

  const codes = expandShapeFamily(weighCodes(elements)).map(({ code }) => code);
  const subjectCodes = parseDesignCodes(codes);

  if (subjectCodes.length === 0) {
    return {
      ...base,
      elements,
      unavailable:
        "USPTO's Design Search Code Manual has no code for anything prop could identify in this image. That is a gap in the reading, not a finding about the register.",
    };
  }

  // Step 3: a pool, by the most precise axis available.
  const classes = (input.classes ?? []).filter(Boolean);
  let pool: MarkbaseRecord[] = [];
  let basis: PoolBasis = "none";

  if (reading.words.length > 0) {
    pool = await poolByText(reading.words, signal);
    if (pool.length > 0) basis = "mark-text";
  }
  if (pool.length === 0 && classes.length > 0) {
    pool = await poolByClass(classes, signal);
    if (pool.length > 0) basis = "nice-class";
  }

  if (pool.length === 0) {
    return {
      ...base,
      elements,
      codes,
      unavailable:
        classes.length === 0
          ? "prop needs either words legible in the mark or a Nice class to search within. No register can be queried by design code, so there is no way to bound a comparison pool without one of the two."
          : "Nothing was retrieved for this class. That is a retrieval limit, not a finding that no similar marks exist.",
    };
  }

  const { designSimilarity, codeRarity, REGISTER_FREQUENCY } = await import("./design-codes");

  const poolCodes = pool
    .map((row) => parseDesignCodes(row.design_search_codes))
    .filter((c) => c.length > 0);
  const rarity = codeRarity(poolCodes, REGISTER_FREQUENCY);

  const seen = new Set<string>();
  const candidates: LogoMatch[] = [];
  let withCodes = 0;

  for (const row of pool) {
    const serial = row.serial_number?.trim();
    if (!serial || seen.has(serial)) continue;
    seen.add(serial);

    const rowCodes = parseDesignCodes(row.design_search_codes);
    if (rowCodes.length === 0) continue;
    withCodes += 1;

    const codeScore = designSimilarity(subjectCodes, rowCodes, rarity);
    if (codeScore <= 0) continue;

    candidates.push({
      serialNumber: serial,
      mark: row.word_mark?.trim() || undefined,
      owner: row.owner_name?.trim() ?? "Owner not recorded",
      status: resolveTrademarkStatusCode(row.status_code?.trim()).status,
      drawingUrl: markDrawingUrl(serial),
      codes: rowCodes.map((c) => c.formatted),
      shared: sharedDesign(subjectCodes, rowCodes),
      codeScore,
    });
  }

  candidates.sort(
    (a, b) => b.codeScore - a.codeScore || a.serialNumber.localeCompare(b.serialNumber),
  );

  /*
   * Step 4: the eye test, on the strongest candidates only.
   *
   * Sequential, and the cap is the point — each comparison is a metered request
   * carrying two images. Ranking by code score first means the budget is spent
   * on the candidates most likely to be worth a reader's attention.
   */
  const compared = candidates.slice(0, LOGO_LIMITS.compared);
  for (const candidate of compared) {
    const verdict = await compareToMark(
      input.image,
      candidate.serialNumber,
      candidate.drawingUrl,
      signal,
    );
    if (verdict) candidate.visual = verdict;
  }

  /*
   * Re-ranked by what the pictures show, with the code score breaking ties.
   *
   * This ordering is the whole answer to "the results were off from what a
   * consumer expected". Codes decide what prop LOOKS at; the drawings decide
   * what it shows first. A candidate the comparison could not reach keeps its
   * code-score position rather than being dropped or sunk — an unrun
   * comparison is missing evidence, not evidence of dissimilarity.
   */
  compared.sort((a, b) => {
    const av = a.visual?.resemblance;
    const bv = b.visual?.resemblance;
    if (av !== undefined && bv !== undefined) return bv - av || b.codeScore - a.codeScore;
    if (av !== undefined) return -1;
    if (bv !== undefined) return 1;
    return b.codeScore - a.codeScore;
  });

  return {
    reading,
    elements,
    codes,
    matches: compared,
    poolSize: seen.size,
    poolWithCodes: withCodes,
    basis,
    classes,
  };
}

/** Canonical assets for the matched marks, so existing components can render them. */
export type LogoSearchAssets = { result: LogoSearchResult; assets: IpAsset[] };
