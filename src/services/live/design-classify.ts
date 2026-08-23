/**
 * Classifying an uploaded image into USPTO design search codes — the pure half.
 *
 * WHY THIS REVERSES A RULE THIS CODEBASE HELD IN CAPITALS. `design-manual.ts`
 * argued that a model must never emit a code, because it would be inventing
 * register vocabulary and a confidently wrong code is indistinguishable from a
 * right one. prop therefore went picture → plain words → full-text search of
 * USPTO's manual → codes. Three measured facts overturned that.
 *
 * FIRST, THE DETOUR PRODUCES WRONG CODES ANYWAY. `?query=numeral` answers with
 * `27.01.02` — "Letters or numerals forming representations of ANIMALS" —
 * because every entry in category 27 contains the word. That was literally the
 * first code prop derived for a convenience-store logo. The rule was not
 * preventing wrong codes; it was preventing one KIND of wrong code and quietly
 * permitting another.
 *
 * SECOND, SELECTION IS NOT INVENTION. prop already ships USPTO's complete
 * captured manual — 1,596 entries in `design-code-names.ts`. A model choosing
 * from that list is classifying against the register's own controlled
 * vocabulary, which is what an examiner does. `selectCodes` then DROPS anything
 * that is not in the list, so a code prop never captured cannot reach a result
 * however confidently it was produced. Invention is impossible by construction
 * rather than by instruction.
 *
 * THIRD, USPTO DOES EXACTLY THIS. Its "Class ACT" tool assigns international
 * classes, design search codes and pseudo marks to filings automatically, and
 * those assignments go on the record prop reads back.
 *
 * MEASURED AGAINST EIGHT REAL IMAGES, five knock-offs beside the marks they
 * copy and three genuine logos as controls: the word-lookup path put the right
 * owner in the pool twice; direct classification put it there five times, and
 * moved the case this was built for — a 7-Eleven knock-off — from nowhere in
 * 500 to rank 17. Uploading 7-Eleven's own logo went from nowhere to rank 4.
 *
 * The safeguard that made the old rule attractive survives intact: every code
 * prop shows carries USPTO's own name beside it, so a reader who thinks the
 * beaver is a groundhog can see precisely where it went wrong.
 *
 * Pure: the taxonomy digest, the prompt, the schema and the validation.
 * `design-classify.server.ts` makes the request.
 */
import { DESIGN_CODE_NAMES } from "./design-code-names";
import type { SeenElement } from "./design-manual";

/** A code the model chose, with the reason it gave. */
export interface ClassifiedCode {
  /** Dotted, exactly as USPTO writes it. */
  code: string;
  /** What in the picture it was chosen for, in the model's words. */
  because: string;
  confidence: "certain" | "likely" | "possible";
}

/**
 * How many codes one image may contribute.
 *
 * An examiner assigns a handful. More than this and the query stops describing
 * a particular mark and starts describing a genre — which is the failure the
 * weighting in `weighCodes` exists to prevent and this cap makes unnecessary to
 * fight.
 */
export const CLASSIFY_LIMIT = 8;

/** Six digits, dotted. Categories and divisions are too broad to search on. */
const SECTION = /^\d{2}\.\d{2}\.\d{2}$/;

const NAMES: ReadonlyMap<string, string> = new Map<string, string>(DESIGN_CODE_NAMES);

/**
 * USPTO's taxonomy, as the model sees it.
 *
 * Every section, with its category and division heading so the model can read
 * the hierarchy rather than a flat list of 1,407 strings. About 90 KB, which at
 * the default vendor's input price is a tenth of a cent per call — cheaper than
 * the second request a two-stage narrowing would need, and it removes the step
 * where a wrong division silently rules out the right section.
 */
export function taxonomyDigest(): string {
  const lines: string[] = [];
  for (const [code, name] of DESIGN_CODE_NAMES) {
    const depth = code.split(".").length;
    lines.push(
      depth === 1
        ? `\n## ${code} ${name}`
        : depth === 2
          ? `\n### ${code} ${name}`
          : `${code}  ${name}`,
    );
  }
  return lines.join("\n").trim();
}

export const CLASSIFY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["codes"],
  properties: {
    codes: {
      type: "array",
      description:
        "Design search codes from the supplied manual that an examiner would assign to this mark. Most important first. Empty if the image is not a mark drawing.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["code", "because", "confidence"],
        properties: {
          code: {
            type: "string",
            description:
              "The code EXACTLY as written in the supplied manual, dotted: 03.09.02. Only a full six-digit section. Never a code that is not in the manual.",
          },
          because: {
            type: "string",
            description:
              "What you can see in the picture that this code covers. A few words, describing the drawing — never a brand name.",
          },
          confidence: {
            type: "string",
            enum: ["certain", "likely", "possible"],
            description: "How sure you are an examiner would assign this code.",
          },
        },
      },
    },
  },
} as const;

/**
 * What the model is told.
 *
 * IT IS ASKED TO CLASSIFY, NOT TO RECALL. The manual travels with the request
 * and the instruction is to choose from it; a code produced from memory is
 * dropped by `selectCodes` because it will not match a captured entry. The
 * brand rule is unchanged and load-bearing for the same reason as everywhere
 * else in prop: a model that recognises a logo answers with the conclusion it
 * already assumed, and fails for exactly the unknown marks this exists to find.
 *
 * The instruction to classify THE CARRIER AND THE MARKINGS is what the earlier
 * word-based path kept missing. A striped four-sided panel with a character on
 * it is catalogued by its panel and its stripes, and a reading that treats
 * those as decoration cannot be matched against one.
 */
export const CLASSIFY_PROMPT = `You are assigning USPTO design search codes to a trademark image, the way a USPTO examiner would.

The complete Design Search Code Manual follows. Choose ONLY codes that appear in it, copied exactly, in the dotted six-digit form.

Rules:
- Classify what is DRAWN. Do not name the company, brand or product, even if you recognise the mark. Describe the drawing as if you had never seen it before.
- Assign the SUBJECT first — the animal, person, object or plant depicted — then the carrier and markings.
- ALWAYS classify the panel, border or outline the mark sits in, if it has one: circles, ovals, squares, rectangles, quadrilaterals, triangles, shields, seals. Examiners code these, and a mark that omits them cannot be matched against one that has them.
- ALWAYS classify stripes, bars or bands laid across the mark if it has them.
- If lettering or numerals form part of the design, use the manual's own sections for that — but only where the manual's wording actually fits what you see. Many of those sections describe letters forming a PICTURE or a picture forming LETTERS; do not use one unless both halves are present in the image.
- Prefer the most specific section that is true. Do not add a code you are only guessing at — an omitted code is a gap, a wrong one is a false finding.
- At most ${String(CLASSIFY_LIMIT)} codes.
- If the image is not a mark drawing — a screenshot, a photograph of a scene, a page of text — return an empty list.

THE MANUAL:

`;

/**
 * Keeps only codes USPTO actually publishes.
 *
 * THE GUARANTEE THAT MAKES THIS SAFE. The model is handed the register's own
 * vocabulary and its answer is checked back against it, so a code that is not
 * in `design-code-names.ts` cannot reach a search however confidently it was
 * returned. Categories and divisions are dropped too — only a full section is
 * specific enough to search a mark by, and padding a division into one would
 * invent a different, real code.
 *
 * Duplicates collapse to their first, most confident, appearance.
 */
export function selectCodes(raw: unknown): ClassifiedCode[] {
  const value = raw as { codes?: unknown } | null | undefined;
  const rows = Array.isArray(value?.codes) ? value.codes : [];

  const out: ClassifiedCode[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const entry = row as Record<string, unknown>;

    const code = String(entry["code"] ?? "").trim();
    if (!SECTION.test(code) || !NAMES.has(code) || seen.has(code)) continue;

    const confidence = entry["confidence"];
    seen.add(code);
    out.push({
      code,
      because: String(entry["because"] ?? "").trim(),
      confidence:
        confidence === "certain" || confidence === "likely" || confidence === "possible"
          ? confidence
          : "possible",
    });
    if (out.length >= CLASSIFY_LIMIT) break;
  }

  return out;
}

/**
 * The classification, expressed as the elements the rest of the pipeline reads.
 *
 * Everything downstream — the weighting, the shape family, the audit trail on
 * screen — already speaks `ResolvedElement`. Presenting a classification in the
 * same shape means the model-selected path and the manual-lookup fallback are
 * interchangeable, and the screen shows its work identically either way.
 *
 * The model's own reason becomes the term, so a reader sees "a small brown
 * animal with a flat tail → 03.09.02 Small mammals other than rabbits…" rather
 * than a bare number.
 */
export function classifiedElements(codes: readonly ClassifiedCode[]) {
  return codes.map((chosen) => ({
    term: chosen.because || (NAMES.get(chosen.code) ?? chosen.code),
    confidence: chosen.confidence,
    hits: [{ code: chosen.code, term: chosen.because, matched: NAMES.get(chosen.code) ?? "" }],
  }));
}

/** The plain-word elements a reading already produced, for the fallback path. */
export type FallbackElements = readonly SeenElement[];
