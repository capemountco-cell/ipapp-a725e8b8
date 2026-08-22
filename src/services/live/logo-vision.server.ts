/**
 * The two questions prop asks a vision model. Server-only: this spends a
 * credential.
 *
 * Both go through `vision.server.ts`, which owns the vendor chain, the schema
 * dialects and the no-retry rule. This module owns the QUESTIONS — what is in
 * this picture, and how alike are these two — and nothing about who answers
 * them.
 *
 * A configured key is capability, never permission: the caller asks for consent
 * before reaching this module, because an uploaded logo may be an unreleased
 * brand and this is the only place in prop that transmits user content rather
 * than retrieving a public record.
 */
import type { LogoReading, VisualVerdictResult } from "./logo-vision";
import { READING_PROMPT, READING_SCHEMA, normalizeReading } from "./logo-vision";
import type { AcceptedImageType } from "./logo-vision";
import { askVision, fetchDrawing } from "./vision.server";

/** An uploaded image, already validated by the caller. */
export interface UploadedImage {
  /** Base64, without a data: prefix. */
  data: string;
  mediaType: AcceptedImageType;
}

/** Re-exported so the server module's callers need only one import. */
export type { VisualVerdictResult as VisualVerdict } from "./logo-vision";

/**
 * How much room the answer is given.
 *
 * FAR MORE THAN THE ANSWER NEEDS, deliberately. A reading is a few hundred
 * tokens, but on a reasoning model the cap covers the reasoning too and the
 * reasoning is spent first — so a budget sized for the answer returns a
 * successful, billed, EMPTY response. See `openAiModelFields` in `vision.ts`.
 *
 * The cap costs nothing unused: output tokens are billed as written, so the
 * only thing a generous ceiling buys is the answer actually arriving.
 */
const READING_TOKENS = 8_000;
const COMPARISON_TOKENS = 6_000;

/**
 * Reads an uploaded logo into plain-English elements.
 *
 * Carries no reading when no vendor could answer — never a partial or invented
 * one. A search that could not look at the image must say so; producing an
 * empty element list would read as "prop looked and saw nothing", which is a
 * finding prop did not make. `attempts` says which vendor declined and how, so
 * the screen can name the cause instead of blaming the picture.
 */
export async function readLogo(
  image: UploadedImage,
  signal?: AbortSignal | undefined,
): Promise<{ reading?: LogoReading; attempts: string[] }> {
  const { answer, attempts } = await askVision(
    {
      images: [{ data: image.data, mediaType: image.mediaType }],
      prompt: READING_PROMPT,
      schema: READING_SCHEMA,
      schemaName: "record_reading",
      maxTokens: READING_TOKENS,
    },
    signal,
  );

  const reading = answer ? normalizeReading(answer.value) : undefined;
  return reading ? { reading, attempts } : { attempts };
}

const VERDICT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["sharedTraits", "differences", "resemblance"],
  properties: {
    sharedTraits: {
      type: "array",
      items: { type: "string" },
      description: "Concrete things both marks show. Plain words, no brand names.",
    },
    differences: {
      type: "array",
      items: { type: "string" },
      description: "Concrete things that plainly differ.",
    },
    resemblance: {
      type: "number",
      description:
        "0 to 1, how alike the two drawings look overall. 1 means visually near-identical.",
    },
  },
} as const;

const COMPARE_PROMPT = `Two trademark drawings are shown. The FIRST is a proposed mark; the SECOND is registered.

Describe how alike they look, as a person glancing at both would see it.

- List only concrete, visible things. "Both show a beaver facing forward", not "both feel rustic".
- List real differences too. Do not talk the reader into a resemblance that is not there.
- Do NOT name any company or brand, even if you recognise one.
- Do NOT say whether either could be registered, whether anyone would be confused, or whether one infringes the other. You are describing two pictures, nothing more.

Score resemblance on appearance alone.`;

/**
 * Compares the uploaded logo against one registered mark's drawing.
 *
 * THIS IS WHAT MAKES THE RESULT MATCH A READER'S EXPECTATION. Shared design
 * codes find candidates, but a code says two marks were each classified under
 * "small mammals" — not that one looks like the other. Two pictures put side by
 * side and described is the step that separates a beaver resembling a beaver
 * from a beaver merely catalogued beside one.
 *
 * The registered drawing is fetched here rather than handed over as a URL: not
 * every vendor will retrieve a remote image, so passing a link would mean the
 * fallback model was asked a different question from the first. TSDR serves
 * these publicly, so no credential is involved.
 */
export async function compareToMark(
  image: UploadedImage,
  serialNumber: string,
  drawingUrl: string,
  signal?: AbortSignal | undefined,
): Promise<VisualVerdictResult | undefined> {
  const drawing = await fetchDrawing(drawingUrl, signal);
  // No drawing, no comparison. Asking a model to compare one picture against
  // nothing would return a number with no second subject behind it.
  if (!drawing) return undefined;

  const { answer } = await askVision(
    {
      images: [{ data: image.data, mediaType: image.mediaType }, drawing],
      prompt: COMPARE_PROMPT,
      schema: VERDICT_SCHEMA,
      schemaName: "record_comparison",
      maxTokens: COMPARISON_TOKENS,
    },
    signal,
  );
  if (!answer) return undefined;

  const input = answer.value as Record<string, unknown>;
  const strings = (value: unknown): string[] =>
    (Array.isArray(value) ? value : [])
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);

  const raw = typeof input["resemblance"] === "number" ? input["resemblance"] : 0;

  return {
    serialNumber,
    sharedTraits: strings(input["sharedTraits"]),
    differences: strings(input["differences"]),
    resemblance: Math.min(1, Math.max(0, raw)),
  };
}
