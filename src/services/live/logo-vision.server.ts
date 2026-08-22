/**
 * Vision requests. Server-only: this module spends a credential.
 *
 * TWO THINGS HERE DIFFER FROM EVERY OTHER ADAPTER IN prop.
 *
 * 1. **It sends user content outward.** Every other live source retrieves a
 *    public record; this one transmits an image someone uploaded, which may be
 *    an unreleased brand. The caller asks for consent before reaching this
 *    module. A configured key is capability, never permission.
 *
 * 2. **It does not go through `http.server.ts`.** That module exists to retry
 *    transient failures and redact credentials, and the official SDK already
 *    does both — with the API's own typed errors, which a hand-rolled fetch
 *    cannot reproduce as the surface evolves. What carries over is the rule
 *    that matters: `maxRetries: 0`, because CLAUDE.md forbids retrying a
 *    metered POST and the SDK would otherwise retry twice by default, billing
 *    three times for one upload.
 */
import Anthropic from "@anthropic-ai/sdk";

import type { LogoReading } from "./logo-vision";
import { READING_PROMPT, READING_SCHEMA, normalizeReading } from "./logo-vision";
import type { AcceptedImageType } from "./logo-vision";

/** An uploaded image, already validated by the caller. */
export interface UploadedImage {
  /** Base64, without a data: prefix. */
  data: string;
  mediaType: AcceptedImageType;
}

async function client(): Promise<Anthropic | undefined> {
  const { anthropicBaseUrl } = await import("./credentials.server");
  const key = process.env["ANTHROPIC_API_KEY"]?.trim();
  if (!key) return undefined;

  return new Anthropic({
    apiKey: key,
    baseURL: anthropicBaseUrl(),
    // Never retry: this is a metered POST and a retry bills again for work the
    // first call may well have completed. One attempt, and a failure is
    // reported as a failure.
    maxRetries: 0,
    timeout: 60_000,
  });
}

const READING_TOOL: Anthropic.Tool = {
  name: "record_reading",
  description: "Record what is visibly drawn in the mark, in plain words only.",
  input_schema: READING_SCHEMA as unknown as Anthropic.Tool["input_schema"],
  // Guarantees the input validates against the schema rather than merely
  // resembling it, so `normalizeReading` is a safety net and not the parser.
  strict: true,
};

/**
 * Reads an uploaded logo into plain-English elements.
 *
 * Returns `undefined` when the model is unreachable or unconfigured — never a
 * partial or invented reading. A search that could not look at the image must
 * say so; producing an empty element list would read as "prop looked and saw
 * nothing", which is a finding prop did not make.
 */
export async function readLogo(
  image: UploadedImage,
  signal?: AbortSignal | undefined,
): Promise<LogoReading | undefined> {
  const anthropic = await client();
  if (!anthropic) return undefined;

  const { visionModel } = await import("./credentials.server");

  try {
    const response = await anthropic.messages.create(
      {
        model: visionModel(),
        max_tokens: 2_000,
        // A description of a picture, not a reasoning problem. Low effort keeps
        // an upload cheap enough to be worth offering at all, and the schema is
        // what holds the output's shape.
        output_config: { effort: "low" },
        tools: [READING_TOOL],
        tool_choice: { type: "tool", name: READING_TOOL.name },
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: image.mediaType, data: image.data },
              },
              { type: "text", text: READING_PROMPT },
            ],
          },
        ],
      },
      { signal: signal ?? null },
    );

    const call = response.content.find(
      (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
    );
    return call ? normalizeReading(call.input) : undefined;
  } catch (error) {
    // Deliberately not rethrown with the request attached: an SDK error can
    // carry request context, and that context here includes a user's image.
    console.error("logo reading failed", error instanceof Error ? error.message : "unknown");
    return undefined;
  }
}

/** One registered mark judged against the uploaded logo, by eye. */
export interface VisualVerdict {
  serialNumber: string;
  /** What the two marks genuinely have in common, in a reader's words. */
  sharedTraits: string[];
  /** What is plainly different, so the reader is not sold the resemblance. */
  differences: string[];
  /**
   * How alike they look, 0–1, from the model's own reading of both pictures.
   *
   * A DESCRIPTION OF APPEARANCE, NOT A VERDICT ON ANYTHING. It says nothing
   * about whether a mark may be registered, whether anyone would be confused,
   * or whether one infringes another — those turn on goods, channels of trade
   * and mark strength, and are a lawyer's call on a multi-factor test. prop
   * shows this beside both drawings and the codes so a reader can weigh it.
   */
  resemblance: number;
}

const VERDICT_TOOL: Anthropic.Tool = {
  name: "record_comparison",
  description: "Record how alike two trademark drawings look.",
  input_schema: {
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
  } as unknown as Anthropic.Tool["input_schema"],
  strict: true,
};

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
 * The registered drawing is passed by URL: TSDR serves it publicly, so the
 * image never has to be fetched, stored or re-uploaded by prop.
 */
export async function compareToMark(
  image: UploadedImage,
  serialNumber: string,
  drawingUrl: string,
  signal?: AbortSignal | undefined,
): Promise<VisualVerdict | undefined> {
  const anthropic = await client();
  if (!anthropic) return undefined;

  const { visionModel } = await import("./credentials.server");

  try {
    const response = await anthropic.messages.create(
      {
        model: visionModel(),
        max_tokens: 1_500,
        output_config: { effort: "low" },
        tools: [VERDICT_TOOL],
        tool_choice: { type: "tool", name: VERDICT_TOOL.name },
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: image.mediaType, data: image.data },
              },
              { type: "image", source: { type: "url", url: drawingUrl } },
              { type: "text", text: COMPARE_PROMPT },
            ],
          },
        ],
      },
      { signal: signal ?? null },
    );

    const call = response.content.find(
      (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
    );
    if (!call) return undefined;

    const input = call.input as Record<string, unknown>;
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
  } catch (error) {
    console.error("mark comparison failed", error instanceof Error ? error.message : "unknown");
    return undefined;
  }
}
