/**
 * Reading an uploaded logo — the pure half.
 *
 * THE ONE RULE THIS MODULE EXISTS TO ENFORCE: the model describes, it never
 * classifies. Its entire output is plain English — "a beaver", "a baseball
 * cap", "the word BUC-EE'S" — and USPTO's own manual turns those words into
 * design codes afterwards. A model asked for `03.09.02` directly would be
 * inventing register vocabulary, and a wrong code invented confidently is
 * indistinguishable from a right one until someone checks the register.
 *
 * Split this way, every step is inspectable. A result can say "prop read a
 * beaver; USPTO codes that 03.09.02" and a reader who thinks the beaver is
 * actually a groundhog can see exactly where it went wrong — and the codes
 * still came from USPTO either way.
 *
 * Pure: the schema, the prompt and the parsing. `logo-vision.server.ts` makes
 * the request.
 */
import type { ResolvedElement, SeenElement } from "./design-manual";

/** What prop asks the model for, and all it is allowed to return. */
export interface LogoReading {
  /**
   * Visual elements, in plain words. No codes — see the module note.
   * Ordered most prominent first, because a mark's subject matters more than
   * its border and the ordering is the only place that survives resolution.
   */
  elements: SeenElement[];
  /**
   * Words legible in the mark, exactly as written.
   *
   * Kept separate from the elements because text is searchable directly: the
   * trademark index matches mark text, so "SUPER FUELS" is a retrieval axis on
   * its own and a far more precise one than any design code.
   */
  words: string[];
  /** One sentence a reader can check the whole reading against. */
  summary: string;
  /** Whether the mark has a figurative element at all. */
  isFigurative: boolean;
}

/**
 * The tool schema the model must fill.
 *
 * Forced tool use rather than free text: a JSON object described in prose comes
 * back subtly different every time and needs a parser that guesses. A schema the
 * API validates does not.
 *
 * `additionalProperties: false` with `strict: true` is what makes the shape a
 * guarantee rather than a hope — without it the model may add fields, and a
 * field prop does not read is a field prop cannot show its work from.
 */
export const READING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["elements", "words", "summary", "isFigurative"],
  properties: {
    elements: {
      type: "array",
      description: "Visual elements in the mark, most prominent first. Plain everyday nouns only.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["term", "confidence"],
        properties: {
          term: {
            type: "string",
            description:
              "The single plainest noun for this element: 'beaver', 'baseball cap', 'circle', 'crown'. Never a code, never a brand name, never a sentence.",
          },
          note: {
            type: "string",
            description: "Where it sits or how it is drawn, if that helps place it.",
          },
          confidence: {
            type: "string",
            enum: ["certain", "likely", "possible"],
            description:
              "How sure you are this element is really there. 'certain' only for something unmistakable.",
          },
        },
      },
    },
    words: {
      type: "array",
      description: "Words legible in the mark, exactly as written. Empty if none.",
      items: { type: "string" },
    },
    summary: {
      type: "string",
      description: "One sentence describing the mark as a whole.",
    },
    isFigurative: {
      type: "boolean",
      description:
        "True if the mark contains any pictorial element. False if it is only text in a plain typeface.",
    },
  },
} as const;

/**
 * What the model is told.
 *
 * The instruction not to name brands is load-bearing and is not about modesty.
 * A model that recognises a logo will happily answer "the Buc-ee's beaver",
 * which would have prop searching the register for a conclusion it had already
 * assumed — and would silently fail for exactly the marks that matter here,
 * the unknown ones. Describing what is drawn, without knowing whose it is, is
 * the only reading that works the same for a famous mark and a new one.
 */
export const READING_PROMPT = `You are describing a trademark logo so it can be looked up in USPTO's Design Search Code Manual.

Describe ONLY what you can see drawn. Follow these rules exactly:

- Use the plainest everyday noun for each element: "beaver", not "rodent mascot"; "baseball cap", not "headwear".
- Name the SUBJECT first — the animal, person, object or plant depicted — then secondary elements, then decorative ones like borders, frames, circles and banners.
- Break compound things apart. A beaver wearing a cap is two elements: "beaver" and "baseball cap".
- Do NOT name the company, brand, or product, even if you recognise the logo. Describe the drawing as if you had never seen it before.
- Do NOT output design codes or numbers. Only words.
- Transcribe any legible words exactly as they appear, into "words".
- If a NUMERAL or a LETTER is drawn as a design feature — large, stylised, or the subject of the mark — add the plain word "numeral" or "letter" as an element in its own right, as well as transcribing the character into "words". USPTO codes these, but only under those words: "number seven" matches nothing in its manual while "numeral" matches the section that covers it.
- If the mark is only text set in a plain typeface with no picture, set isFigurative to false and leave elements empty.

Be honest about uncertainty: mark an element "possible" rather than leaving it out, and "certain" only when it is unmistakable.`;

/** Clamps a model reading into the shape the rest of the pipeline expects. */
export function normalizeReading(raw: unknown): LogoReading | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as Record<string, unknown>;

  const elements: SeenElement[] = [];
  for (const item of Array.isArray(value["elements"]) ? value["elements"] : []) {
    if (!item || typeof item !== "object") continue;
    const element = item as Record<string, unknown>;
    const term = typeof element["term"] === "string" ? element["term"].trim() : "";
    if (!term) continue;

    const confidence = element["confidence"];
    const note = typeof element["note"] === "string" ? element["note"].trim() : "";

    elements.push({
      term,
      confidence:
        confidence === "certain" || confidence === "likely" || confidence === "possible"
          ? confidence
          : // An unrecognised confidence is treated as the WEAKEST, never the
            // strongest. Reading a malformed value as "certain" would let a
            // model's formatting slip raise prop's stated confidence.
            "possible",
      ...(note ? { note } : {}),
    });
  }

  const words = (Array.isArray(value["words"]) ? value["words"] : [])
    .map((word) => (typeof word === "string" ? word.trim() : ""))
    .filter(Boolean);

  return {
    elements,
    words: [...new Set(words)],
    summary: typeof value["summary"] === "string" ? value["summary"].trim() : "",
    // Absent means false: claiming a mark is figurative when the model did not
    // say so would send prop looking for design matches that cannot exist.
    isFigurative: value["isFigurative"] === true,
  };
}

/**
 * What a reading returns to the browser.
 *
 * Lives in the pure module so a component can name it: `server-only.test.ts`
 * rejects even an `import type` reaching into a `.server` file, and the
 * boundary is worth more than the convenience of one import.
 */
export interface LogoReadingResult {
  reading: LogoReading;
  /** Each term with the codes USPTO's manual gave it. The audit trail. */
  elements: ResolvedElement[];
  /** Those codes, most corroborated first. Dotted. */
  codes: string[];
}

/**
 * Why an image could not be read, when it could not.
 *
 * IT NAMES THE CAUSE, and that is the point. Every one of these used to reach
 * the screen as the same sentence — "prop could not read this image" — which is
 * true and useless: it points the reader at their picture when the cause was a
 * deployment with no vision key, a vendor answering 401, or a model that spent
 * its entire budget reasoning and wrote nothing. Four rounds of investigation
 * went into a question the server could have answered on the first screen.
 *
 * Distinguishing them also decides who can act. `unsupported-type` and
 * `too-large` are the reader's to fix and were never sent anywhere.
 * `no-vendor` and `vendor-failed` are the operator's, and nothing the reader
 * does will help.
 */
export interface LogoUnreadable {
  unreadable: "unsupported-type" | "too-large" | "no-vendor" | "vendor-failed" | "error";
  /**
   * One phrase per vendor asked, in order — vendor label plus its HTTP status,
   * or a fixed phrase. Never a response body, never a key. Empty unless
   * `unreadable` is `vendor-failed`.
   */
  attempts: string[];
}

export type LogoReadingOutcome = LogoReadingResult | LogoUnreadable;

export const isReadingResult = (outcome: LogoReadingOutcome): outcome is LogoReadingResult =>
  !("unreadable" in outcome);

/**
 * The sentence a reader sees when their image could not be read.
 *
 * Pure so it is testable and so the wording lives beside the reasons it
 * describes. Every branch says what happened and, where it matters, whose
 * problem it is — and none of them implies a finding about the mark.
 */
export function describeUnreadable(failure: LogoUnreadable): string {
  switch (failure.unreadable) {
    case "unsupported-type":
      return "prop reads PNG, JPEG, GIF and WebP images. That file is none of them, so nothing was sent and nothing was spent.";
    case "too-large":
      return "That image is over prop's 3.5 MB limit, so nothing was sent and nothing was spent. A smaller copy will read fine.";
    case "no-vendor":
      return "This deployment has no vision provider configured, so no image can be read at all. A configuration gap, not a finding about the mark.";
    case "vendor-failed":
      return `prop could not read this image: ${listAttempts(failure.attempts)}. That is a limit of the retrieval, not a finding about the mark.`;
    default:
      return "prop could not read this image. That is a limit of the retrieval, not a finding about the mark.";
  }
}

/** "OpenAI answered 401 and Google answered 403". Oxford-free, one clause. */
function listAttempts(attempts: readonly string[]): string {
  if (attempts.length === 0) return "no provider answered";
  if (attempts.length === 1) return attempts[0] ?? "no provider answered";
  return `${attempts.slice(0, -1).join(", ")} and ${attempts[attempts.length - 1] ?? ""}`;
}

/** One registered mark judged against the upload, by eye. */
export interface VisualVerdictResult {
  serialNumber: string;
  /** What the two marks genuinely share, in a reader's words. */
  sharedTraits: string[];
  /** What plainly differs, so the reader is not sold the resemblance. */
  differences: string[];
  /**
   * How alike they look, 0–1.
   *
   * A DESCRIPTION OF APPEARANCE AND NOTHING ELSE. It says nothing about whether
   * a mark may be registered, whether anyone would be confused, or whether one
   * infringes another — those turn on goods, trade channels and mark strength
   * under a multi-factor legal test, on evidence prop does not hold.
   */
  resemblance: number;
}

/** Image types prop accepts, and what the API will take. */
export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;

export type AcceptedImageType = (typeof ACCEPTED_IMAGE_TYPES)[number];

export const isAcceptedImageType = (type: string): type is AcceptedImageType =>
  (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(type);

/**
 * Cap on an uploaded image.
 *
 * Below the API's own 5MB per-image limit, with room for the base64 expansion
 * that happens in transit — a 5MB file is about 6.7MB encoded and would be
 * rejected after prop had already accepted it from the user.
 */
export const MAX_IMAGE_BYTES = 3_500_000;
