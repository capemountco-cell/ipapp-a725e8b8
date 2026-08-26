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

/**
 * What kind of picture this is.
 *
 * THE IMAGE IS NOT ALWAYS A LOGO, and assuming it was made prop useless on the
 * commonest thing people actually paste: a screenshot. Dropped a TechCrunch
 * article headed "Meta brings Pocket, an app that lets you vibe-code and share
 * games", prop hunted for design codes in a page of body text, found none, and
 * said USPTO's manual had no code for what it saw — a true sentence answering a
 * question nobody asked.
 *
 * The IP question in that picture is written in it: does Meta hold a mark for
 * POCKET? That is a question prop can answer from the register, and it needs no
 * design code at all.
 */
export type ImageKind = "mark" | "screenshot" | "photo" | "other";

/** What prop asks the model for, and all it is allowed to return. */
export interface LogoReading {
  /**
   * What the picture IS, which decides what prop does with it. A mark drawing
   * goes to the design index; anything else goes to the register by NAME.
   */
  kind: ImageKind;
  /**
   * Brand or product names LEGIBLE in the image. Transcribed, never inferred —
   * see the prompt.
   */
  brands: string[];
  /** Organizations legible in the image. Same rule. */
  organizations: string[];
  /**
   * The main heading or title legible in the image.
   *
   * Free — the model is already looking. It is what lets a reader confirm prop
   * read the right thing, and it is a near-unique string if the source ever
   * needs finding.
   */
  headline?: string | undefined;
  /**
   * A web address legible in the image — browser chrome, a watermark, a footer.
   *
   * READ, never fetched. Its registrable domain names a company through the
   * same deterministic rule the search box already uses for a typed URL, which
   * is one more candidate owner at no cost and no new vendor. prop does not
   * retrieve the page: that would be scraping, and § Out of scope governs it.
   */
  sourceUrl?: string | undefined;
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
  required: ["kind", "brands", "organizations", "elements", "words", "summary", "isFigurative"],
  properties: {
    kind: {
      type: "string",
      enum: ["mark", "screenshot", "photo", "other"],
      description:
        "What this image IS. 'mark' only for a logo or mark drawing on its own. 'screenshot' for a captured screen, article, web page or app. 'photo' for a photograph of a real scene. 'other' for anything else.",
    },
    headline: {
      type: "string",
      description:
        "The main heading or title text legible in the image, exactly as written. Empty if there is none.",
    },
    sourceUrl: {
      type: "string",
      description:
        "A web address legible in the image — in a browser address bar, a watermark or a footer. Exactly as written. Empty if none is visible. Never a URL you inferred from recognising the site.",
    },
    brands: {
      type: "array",
      description:
        "Brand or product names you can READ in the image, exactly as written. Empty if none are legible. Never a name you inferred rather than read.",
      items: { type: "string" },
    },
    organizations: {
      type: "array",
      description:
        "Company or organization names you can READ in the image, exactly as written. Empty if none are legible.",
      items: { type: "string" },
    },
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
 * TWO RULES ABOUT NAMES, AND THE LINE BETWEEN THEM IS THE WHOLE THING.
 *
 * READ, ALWAYS. A name written in the picture is data: "Meta" and "Pocket" in a
 * screenshot are text on a screen, and transcribing them is OCR. That is what
 * turns a pasted article into a question prop can answer — does Meta hold a
 * mark reading POCKET? — and refusing to read them left prop hunting for design
 * codes in a page of body text.
 *
 * INFER, NEVER. A model that RECOGNISES a logo answers "the Buc-ee's beaver",
 * which has prop searching the register for a conclusion it already assumed,
 * and fails for exactly the unknown marks this exists to find. The elements it
 * describes must therefore stay nameless even when it knows whose they are.
 *
 * So: transcribe what is written, never supply what is not. The same model does
 * both, and the difference is whether the characters are visibly there.
 */
export const READING_PROMPT = `You are reading an uploaded image so Bird can look up what it shows in the US trademark register.

FIRST, say what the image IS, in "kind":
- "mark" — a logo or mark drawing on its own, with nothing else around it.
- "screenshot" — a captured screen, article, web page, app or listing.
- "photo" — a photograph of a real scene, sign or product.
- "other" — anything else.

THEN transcribe, exactly as written and only when the characters are visibly present:
- every brand and product name, into "brands"
- every company or organization name, into "organizations"
- the main heading or title, into "headline"
- any web address shown in a browser bar, watermark or footer, into "sourceUrl"
 This is transcription, not recognition: put a name there only because the characters are visibly present. Never add one because you recognise the subject. Leave the arrays empty if nothing is legible.

If "kind" is anything other than "mark", that is all that matters — leave "elements" empty and set isFigurative false. Bird searches the register by NAME for those images; design codes do not apply to a screenshot.

The rest applies only when "kind" is "mark". Describe ONLY what you can see drawn:

- Use the plainest everyday noun for each element: "beaver", not "rodent mascot"; "baseball cap", not "headwear".
- Name the SUBJECT first — the animal, person, object or plant depicted — then secondary elements, then the shape and markings the mark is built from.
- Break compound things apart. A beaver wearing a cap is two elements: "beaver" and "baseball cap".
- ALWAYS name the panel or outline the mark sits in, as its own element: "circle", "oval", "square", "rectangle", "triangle", "shield", "banner". For any four-sided panel — including a trapezoid, a slanted box or a tapered one — use the word "quadrilateral". USPTO's manual has no entry for "trapezoid" and returns nothing at all for it.
- ALWAYS add "bands" as an element if the mark carries stripes, bars, or blocks of colour laid across it, and say in the note whether they run horizontally, vertically or diagonally. USPTO indexes every one of those under that word; "stripes" matches nothing in its manual.
 The shape and the bands are not decoration when they are what the mark is made of. A striped panel with a character on it is catalogued by its panel and its stripes, and a mark that omits them cannot be matched against one.
- Do NOT name the company, brand, or product, even if you recognise the logo. Describe the drawing as if you had never seen it before.
- Do NOT output design codes or numbers. Only words.
- Transcribe any legible words exactly as they appear, into "words".
- If a NUMERAL or a LETTER is drawn as a design feature — large, stylised, or the subject of the mark — add the plain word "numeral" or "letter" as an element in its own right, as well as transcribing the character into "words". USPTO codes these, but only under those words: "number seven" matches nothing in its manual while "numeral" matches the section that covers it.
- If the mark is only text set in a plain typeface with no picture, set isFigurative to false and leave elements empty.

Be honest about uncertainty: mark an element "possible" rather than leaving it out, and "certain" only when it is unmistakable.`;

/**
 * How many names one image may contribute.
 *
 * A screenshot of a busy page names a lot of companies, and each one costs a
 * metered search. The cap is on what prop will ACT on, and the screen says what
 * it used.
 */
export const NAME_LIMIT = 4;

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

  const names = (key: string): string[] => {
    const seen = (Array.isArray(value[key]) ? value[key] : [])
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => item.length > 1);
    return [...new Set(seen)].slice(0, NAME_LIMIT);
  };

  const words = (Array.isArray(value["words"]) ? value["words"] : [])
    .map((word) => (typeof word === "string" ? word.trim() : ""))
    .filter(Boolean);

  const kind = value["kind"];

  return {
    // Absent means "mark", because that is the path that costs nothing extra
    // and is what every earlier reading meant. An unrecognised value is not
    // treated as a screenshot: a wrong branch searches the wrong register axis.
    kind: kind === "screenshot" || kind === "photo" || kind === "other" ? kind : "mark",
    brands: names("brands"),
    organizations: names("organizations"),
    ...(typeof value["headline"] === "string" && value["headline"].trim()
      ? { headline: value["headline"].trim() }
      : {}),
    ...(typeof value["sourceUrl"] === "string" && value["sourceUrl"].trim()
      ? { sourceUrl: value["sourceUrl"].trim() }
      : {}),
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
  /**
   * How much of the picture each code accounts for, positionally aligned with
   * `codes`.
   *
   * Parallel rather than a list of pairs because `codes` is what every screen
   * already displays and what the index is queried with; adding a second array
   * leaves both untouched. `weighCodes` produces them together, so the two are
   * only ever built in one place.
   *
   * Without these the query is a flat set and a term's influence grows with how
   * many codes USPTO's manual happens to list for the word — a fact about the
   * manual, not the mark. Measured on a red apple bearing a white cross: two
   * thirds of the query was about the leaf, and Apple Inc.'s own exactly-coded
   * marks ranked 494th.
   */
  codeWeights: number[];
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
      return "Bird reads PNG, JPEG, GIF and WebP images. That file is none of them, so nothing was sent and nothing was spent.";
    case "too-large":
      return "That image is over Bird's 3.5 MB limit, so nothing was sent and nothing was spent. A smaller copy will read fine.";
    case "no-vendor":
      return "Image reading is unavailable just now, so this picture was not read. A gap on Bird\u2019s side, not a finding about the mark — try again in a moment.";
    case "vendor-failed":
      return `Bird could not read this image: ${listAttempts(failure.attempts)}. That is a limit of the retrieval, not a finding about the mark.`;
    default:
      return "Bird could not read this image. That is a limit of the retrieval, not a finding about the mark.";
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
