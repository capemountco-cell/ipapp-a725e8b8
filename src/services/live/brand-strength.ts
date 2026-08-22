/**
 * A model-scored assessment of an IP portfolio — the pure half.
 *
 * WHAT MAKES THIS DIFFERENT FROM EVERY OTHER NUMBER IN prop, and it has to be
 * said plainly: it is a JUDGEMENT, not a count. Ownership clarity, data
 * completeness and source confidence are functions of the record set and can be
 * recomputed by hand from what is on screen. This one is a model reading a
 * portfolio and forming a view, and no amount of presentation makes that the
 * same kind of thing.
 *
 * So it is built to be as close to traceable as a judgement can be:
 *
 * 1. **The model sees the RECORDS, never the name.** `buildDigest` deliberately
 *    omits the entity, so the score cannot come from what the model happens to
 *    know about a famous brand. Handed "Nike" it would return a number about
 *    Nike; handed a portfolio it returns a number about the portfolio, and only
 *    the second is a finding prop can stand behind. This is the same rule the
 *    logo prompt follows when it forbids naming the brand, and for the same
 *    reason: a model that recognises the subject stops describing the evidence.
 * 2. **Every factor must cite what it read.** The schema requires a `finding`
 *    per factor, and the screen prints them. A score with no visible reasoning
 *    is a vibe with a number attached.
 * 3. **What it cannot see travels with it.** `limits` is required and never
 *    empty. US registers only, no EU/UK/WIPO counterparts, no unregistered
 *    rights, no use in commerce, no revenue.
 *
 * IT IS STILL NOT A VALUATION, NOT A LEGAL RISK SCORE, AND NOT A PREDICTION OF
 * REGISTRABILITY. Those remain out of scope: they turn on evidence prop does
 * not hold, and each is a conclusion someone could be harmed by relying on.
 */

/** The bands a score falls into. Wording describes RECORDS, never a business. */
export type StrengthBand = "limited" | "developing" | "established" | "extensive";

export interface StrengthFactor {
  /** Short label: "Class coverage", "Status mix". */
  label: string;
  /** What the records actually showed. The citation for this factor. */
  finding: string;
  effect: "raises" | "lowers" | "neutral";
}

export interface BrandStrength {
  /** 0–100, describing the recorded portfolio and nothing else. */
  score: number;
  band: StrengthBand;
  /** One sentence a reader can check against the factors. */
  summary: string;
  factors: StrengthFactor[];
  /** What the assessment could not see. Never empty. */
  limits: string[];
  /** Which model produced it, so a reader knows who formed the view. */
  model?: string | undefined;
}

/**
 * The record digest a model is asked to assess.
 *
 * Counts and shapes only. No entity name, no owner names — see the module note.
 */
export interface PortfolioDigest {
  assets: number;
  trademarks: number;
  patents: number;
  active: number;
  pending: number;
  inactive: number;
  undetermined: number;
  jurisdictions: number;
  recordedOwners: number;
  assignmentEvents: number;
  ownershipClarityPct: number;
  dataCompletenessPct: number;
  /** Distinct Nice classes across the trademarks, ascending. */
  classes: string[];
  /** Earliest and latest filing year in the retrieved records. */
  fromYear: number;
  toYear: number;
  /** Filings per year, most recent first, capped so the prompt stays small. */
  recentFilings: Array<{ year: number; count: number }>;
  /** A sample of mark wording, so the model can judge breadth of naming. */
  markSample: string[];
  /** Registers actually searched. Names what the score is blind to. */
  registers: string[];
}

export const BAND_THRESHOLD: Record<StrengthBand, number> = {
  limited: 0,
  developing: 35,
  established: 60,
  extensive: 80,
};

/** The band a score falls in. The model proposes one; this is the authority. */
export function bandFor(score: number): StrengthBand {
  if (score >= BAND_THRESHOLD.extensive) return "extensive";
  if (score >= BAND_THRESHOLD.established) return "established";
  if (score >= BAND_THRESHOLD.developing) return "developing";
  return "limited";
}

/** How many marks and years the prompt carries. Enough to judge, small enough to send. */
export const DIGEST_LIMITS = { marks: 40, years: 12 } as const;

/**
 * Builds the digest from a profile's own figures.
 *
 * Pure and total: every field comes from `metrics`, `assets` and `coverage`,
 * which are themselves derived by `quantify.ts`. Nothing is invented, and an
 * empty portfolio produces an empty digest rather than a placeholder one.
 */
export function buildDigest(profile: {
  metrics: {
    identifiableAssets: number;
    trademarks: number;
    patents: number;
    active: number;
    pending: number;
    inactive: number;
    undetermined: number;
    jurisdictions: number;
    recordedOwnerEntities: number;
    assignmentEvents: number;
    ownershipClarityPct: number;
    dataCompletenessPct: number;
  };
  assets: Array<{
    title?: string | undefined;
    classifications?: readonly string[] | undefined;
    filingDate?: string | undefined;
  }>;
  filingTrend: ReadonlyArray<{ year: number; trademarks: number; patents: number }>;
  coverage: { fromYear: number; toYear: number };
  registers: ReadonlyArray<{ label: string }>;
}): PortfolioDigest {
  const classes = new Set<string>();
  for (const asset of profile.assets) {
    for (const value of asset.classifications ?? []) {
      const trimmed = value.trim();
      if (trimmed) classes.add(trimmed);
    }
  }

  const marks = profile.assets
    .map((asset) => (asset.title ?? "").trim())
    .filter(Boolean)
    // Deduplicated: a portfolio filing the same wording in eight classes should
    // not read to the model as eight different brands.
    .filter((title, index, all) => all.indexOf(title) === index)
    .slice(0, DIGEST_LIMITS.marks);

  return {
    assets: profile.metrics.identifiableAssets,
    trademarks: profile.metrics.trademarks,
    patents: profile.metrics.patents,
    active: profile.metrics.active,
    pending: profile.metrics.pending,
    inactive: profile.metrics.inactive,
    undetermined: profile.metrics.undetermined,
    jurisdictions: profile.metrics.jurisdictions,
    recordedOwners: profile.metrics.recordedOwnerEntities,
    assignmentEvents: profile.metrics.assignmentEvents,
    ownershipClarityPct: profile.metrics.ownershipClarityPct,
    dataCompletenessPct: profile.metrics.dataCompletenessPct,
    classes: [...classes].sort(),
    fromYear: profile.coverage.fromYear,
    toYear: profile.coverage.toYear,
    recentFilings: [...profile.filingTrend]
      .sort((a, b) => b.year - a.year)
      .slice(0, DIGEST_LIMITS.years)
      // Summed rather than split: the model is judging filing CURRENCY, and
      // the type split is already in the counts above.
      .map((point) => ({ year: point.year, count: point.trademarks + point.patents })),
    markSample: marks,
    registers: profile.registers.map((register) => register.label),
  };
}

export const STRENGTH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["score", "band", "summary", "factors", "limits"],
  properties: {
    score: {
      type: "integer",
      description:
        "0 to 100, describing ONLY the recorded portfolio: how much is registered, how broadly, how current, how cleanly owned. Not the company's value, size or reputation.",
    },
    band: {
      type: "string",
      enum: ["limited", "developing", "established", "extensive"],
      description: "The band the score falls in.",
    },
    summary: {
      type: "string",
      description:
        "One sentence describing the portfolio as recorded. Never names or guesses the company.",
    },
    factors: {
      type: "array",
      description: "Between three and six factors, each citing what the records showed.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "finding", "effect"],
        properties: {
          label: { type: "string", description: "Two or three words: 'Class coverage'." },
          finding: {
            type: "string",
            description:
              "The figures behind this factor, quoted from the digest. 'Twelve Nice classes, concentrated in 009 and 042.'",
          },
          effect: { type: "string", enum: ["raises", "lowers", "neutral"] },
        },
      },
    },
    limits: {
      type: "array",
      description: "What this assessment could not see. Never empty.",
      items: { type: "string" },
    },
  },
} as const;

export const STRENGTH_PROMPT = `You are assessing a trademark and patent portfolio from register records alone.

You are given counts, statuses, classes, filing years and a sample of mark wording. You are NOT given the company's name, and you must not guess it or write as if you know whose portfolio this is.

Score 0-100 on what the RECORDS support:
- How much is registered, and how much is still pending or lapsed.
- How broadly it covers goods and services (Nice classes) and jurisdictions.
- How current the filing activity is.
- How cleanly ownership is recorded.

Rules you must follow exactly:
- Every factor must quote figures from the data you were given. Do not assert anything the records do not show.
- Do NOT estimate monetary value, revenue, market share or brand recognition.
- Do NOT say whether any mark is registrable, enforceable, infringing, or at risk. That is a legal question on evidence you do not have.
- Do NOT name or speculate about the company, its industry or its products beyond what the mark wording plainly says.
- "limits" must always list what this assessment could not see — at minimum that only the named registers were searched and that unregistered rights and actual use in commerce are invisible here.

A small, tidy, current portfolio scores higher than a large, lapsed, contested one. Breadth of class coverage matters more than raw count.`;

/** Clamps a model answer into the shape the UI renders. */
export function normalizeStrength(raw: unknown, model?: string): BrandStrength | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as Record<string, unknown>;

  const rawScore = typeof value["score"] === "number" ? value["score"] : Number.NaN;
  if (!Number.isFinite(rawScore)) return undefined;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  const factors: StrengthFactor[] = [];
  for (const item of Array.isArray(value["factors"]) ? value["factors"] : []) {
    if (!item || typeof item !== "object") continue;
    const factor = item as Record<string, unknown>;
    const label = typeof factor["label"] === "string" ? factor["label"].trim() : "";
    const finding = typeof factor["finding"] === "string" ? factor["finding"].trim() : "";
    // A factor with no finding is a claim with no citation, which is the one
    // thing this feature must not put on screen. Dropped, not shown bare.
    if (!label || !finding) continue;

    const effect = factor["effect"];
    factors.push({
      label,
      finding,
      effect: effect === "raises" || effect === "lowers" ? effect : "neutral",
    });
  }

  const limits = (Array.isArray(value["limits"]) ? value["limits"] : [])
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);

  return {
    score,
    // Derived here rather than taken from the model: the band and the number
    // must agree, and a model that returns 82 with "developing" would otherwise
    // put a contradiction on screen.
    band: bandFor(score),
    summary: typeof value["summary"] === "string" ? value["summary"].trim() : "",
    factors,
    limits: limits.length > 0 ? limits : [FALLBACK_LIMIT],
    model,
  };
}

/**
 * Used when a model returns no limits of its own.
 *
 * Never an empty list: the caveat is the part of this feature that keeps it
 * honest, and a missing one would present a partial-coverage judgement as a
 * complete one.
 */
export const FALLBACK_LIMIT =
  "Based on the registers prop searched. Unregistered rights, actual use in commerce and non-US counterparts are not visible here.";

/**
 * What an assessment call returned.
 *
 * Lives in the PURE module because `source-status.ts` names it, and
 * `server-only.test.ts` rejects even an `import type` reaching into a
 * `.server` file — the boundary is worth more than the convenience.
 */
export interface StrengthOutcome {
  assessment?: BrandStrength;
  /** One phrase per vendor asked. Vendor label plus status, never a body. */
  attempts: string[];
}

/** The sentence shown under every score, in prop's own words rather than a model's. */
export const STRENGTH_DISCLAIMER =
  "A model's reading of the records above — not a valuation, and not an opinion on whether any mark is registrable or enforceable. It is given the counts, classes, statuses and mark wording on this page, and never the company's name, so the score describes the portfolio rather than the brand's reputation.";
