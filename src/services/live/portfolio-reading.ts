/**
 * A model's READING of an IP portfolio — the pure half.
 *
 * WHAT THIS IS NOT, AND WHY IT STOPPED BEING THAT. It was a 0–100 score with
 * bands, and the score was the wrong shape for this product. Every other figure
 * on a profile page has a referent: "ownership clarity 83%" means 83% of
 * canonical assets have exactly one resolved recorded owner and no unresolved
 * conflict, and a reader can count it from the records below. "64 / 100,
 * Established" means nothing in particular. There was no denominator, and the
 * band thresholds were invented.
 *
 * THE SAFEGUARDS MADE IT WORSE. Requiring each factor to cite a figure sounded
 * rigorous, but the citations were figures already on the page, restated — so
 * the panel read as though the number were derived from evidence when the
 * evidence was decoration and the number was a guess. Sitting in the same card
 * style at the foot of a column of traceable metrics, it borrowed their
 * credibility. An openly subjective score would have been more honest than one
 * dressed as a measurement, and neither belongs here.
 *
 * WHAT A MODEL ACTUALLY ADDS is reading, not rating. Given forty mark texts,
 * filing years and status codes it can say things no formula can — that a
 * portfolio splits into two brand families, that one of them has nothing
 * registered, that filing stopped three years ago. Each of those is checkable
 * against the records on the same page, and none of them is a number nobody
 * defined.
 *
 * Three rules keep it that way:
 *
 * 1. **The model sees the RECORDS, never the name.** `buildDigest` omits the
 *    entity and the owners on purpose. Handed "Nike" a model writes about Nike
 *    from memory; handed a portfolio it writes about the portfolio. Same rule
 *    as the logo prompt forbidding brand names, and the same reason.
 * 2. **Every observation carries the figures it rests on.** An observation
 *    without evidence is dropped rather than shown bare.
 * 3. **What it could not see travels with it.** `limits` is required and never
 *    empty.
 *
 * VALUATION, LEGAL RISK AND REGISTRABILITY REMAIN OUT OF SCOPE, and so does the
 * strength score this replaced. The prompt forbids all of them by name.
 */

/** One thing the records show, with the figures behind it. */
export interface Observation {
  /** What the records show, in a sentence. */
  text: string;
  /** The figures it rests on, quoted from the digest. The citation. */
  evidence: string;
}

export interface PortfolioReading {
  /** One sentence describing the portfolio as recorded. */
  headline: string;
  /** What the model noticed. Never scored, never ranked. */
  observations: Observation[];
  /**
   * What the records do NOT contain — a lapsed family, a gap in filing, an
   * unregistered line. Stated as observation, never as advice: what to file is
   * a decision on evidence prop does not hold.
   */
  gaps: string[];
  /** What the reading could not see at all. Never empty. */
  limits: string[];
  /** Which model wrote it, so a reader knows whose reading this is. */
  model?: string | undefined;
}

/**
 * The record digest a model is asked to read.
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
  /** A sample of mark wording, so the model can see the naming. */
  markSample: string[];
  /** Registers actually searched. Names what the reading is blind to. */
  registers: string[];
}

/** What a reading call returned. */
export interface ReadingOutcome {
  reading?: PortfolioReading;
  /** One phrase per vendor asked. Vendor label plus status, never a body. */
  attempts: string[];
}

/** How many marks and years the prompt carries. Enough to read, small enough to send. */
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
      // Summed rather than split: the reading is about filing activity, and
      // the type split is already in the counts above.
      .map((point) => ({ year: point.year, count: point.trademarks + point.patents })),
    markSample: marks,
    registers: profile.registers.map((register) => register.label),
  };
}

export const READING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "observations", "gaps", "limits"],
  properties: {
    headline: {
      type: "string",
      description:
        "One sentence describing the portfolio as recorded. Never names or guesses the company, and contains no score or rating.",
    },
    observations: {
      type: "array",
      description: "Between three and six things the records show.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "evidence"],
        properties: {
          text: {
            type: "string",
            description:
              "What the records show, in one sentence. 'The marks fall into two families, and only the older one has registrations.'",
          },
          evidence: {
            type: "string",
            description:
              "The figures this rests on, quoted from the data given. '9 trademarks, classes 009/035/043, 7 active and 3 pending.'",
          },
        },
      },
    },
    gaps: {
      type: "array",
      description:
        "What the records do NOT contain: a year with no filings, a family with nothing registered, a class present in one line and absent in another. Observations, never recommendations.",
      items: { type: "string" },
    },
    limits: {
      type: "array",
      description: "What this reading could not see. Never empty.",
      items: { type: "string" },
    },
  },
} as const;

export const READING_PROMPT = `You are describing a trademark and patent portfolio from register records alone.

You are given counts, statuses, classes, filing years and a sample of mark wording. You are NOT given the company's name, and you must not guess it or write as if you know whose portfolio this is.

Describe what the records show. Useful things to notice:
- Whether the marks group into families, and how those families differ.
- Which are registered and which are still pending or lapsed.
- How the coverage sits across classes and jurisdictions.
- When filing activity started, peaked, or stopped.
- Whether ownership is recorded cleanly or split across entities.

Rules you must follow exactly:
- Every observation must quote figures from the data you were given. Do not assert anything the records do not show.
- Do NOT give a score, a rating, a grade, or any number out of ten or a hundred. You are describing, not ranking.
- Do NOT estimate monetary value, revenue, market share or brand recognition.
- Do NOT say whether any mark is registrable, enforceable, infringing, or at risk, and do NOT recommend what to file or protect. Those are legal questions on evidence you do not have.
- Do NOT name or speculate about the company, its industry or its products beyond what the mark wording plainly says.
- "gaps" states what the records do not contain. Phrase each as an observation, never as advice.
- "limits" must always list what this reading could not see — at minimum that only the named registers were searched and that unregistered rights and actual use in commerce are invisible here.`;

/** Clamps a model answer into the shape the UI renders. */
export function normalizeReadingResult(raw: unknown, model?: string): PortfolioReading | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as Record<string, unknown>;

  const headline = typeof value["headline"] === "string" ? value["headline"].trim() : "";

  const observations: Observation[] = [];
  for (const item of Array.isArray(value["observations"]) ? value["observations"] : []) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const text = typeof entry["text"] === "string" ? entry["text"].trim() : "";
    const evidence = typeof entry["evidence"] === "string" ? entry["evidence"].trim() : "";
    // An observation with no evidence is a claim with no citation, which is the
    // one thing this feature must not put on screen. Dropped, not shown bare.
    if (!text || !evidence) continue;
    observations.push({ text, evidence });
  }

  /*
   * NOTHING TO SHOW IS NOT A READING. A headline with no observations behind it
   * is exactly the shape this replaced — an assertion with no evidence — so it
   * is refused rather than rendered.
   */
  if (!headline || observations.length === 0) return undefined;

  const strings = (key: string): string[] =>
    (Array.isArray(value[key]) ? value[key] : [])
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);

  const limits = strings("limits");

  return {
    headline,
    observations,
    gaps: strings("gaps"),
    limits: limits.length > 0 ? limits : [FALLBACK_LIMIT],
    model,
  };
}

/**
 * Used when a model returns no limits of its own.
 *
 * Never an empty list: the caveat is the part of this feature that keeps it
 * honest, and a missing one would present a partial-coverage reading as a
 * complete one.
 */
export const FALLBACK_LIMIT =
  "Based on the registers prop searched. Unregistered rights, actual use in commerce and non-US counterparts are not visible here.";

/** The sentence shown under every reading, in prop's own words rather than a model's. */
export const READING_DISCLAIMER =
  "A model's reading of the records on this page — not a score, not a valuation, and not an opinion on whether any mark is registrable or enforceable. It is given the counts, classes, statuses and mark wording shown here, and never the company's name, so it describes the portfolio rather than the brand's reputation. Check each observation against the records above.";
