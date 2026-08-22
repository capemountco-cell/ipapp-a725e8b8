import { describe, expect, it } from "vitest";

import { READING_SCHEMA } from "./logo-vision";
import {
  DEFAULT_VISION_MODEL,
  DEFAULT_VISION_ORDER,
  describeRecipients,
  openAiModelFields,
  parseVisionOrder,
  toGeminiSchema,
  toOpenAiStrictSchema,
} from "./vision";

type Json = Record<string, unknown>;

describe("parseVisionOrder", () => {
  it("reads an explicit order", () => {
    expect(parseVisionOrder("google,openai")).toEqual(["google", "openai"]);
    expect(parseVisionOrder(" anthropic  google ")).toEqual(["anthropic", "google"]);
  });

  it("falls back to the default rather than to nothing", () => {
    /*
     * An empty chain would switch the logo search off, and it would present as
     * "the model could not read this image" — a typo in an env var reported as
     * a finding about the picture.
     */
    for (const bad of [undefined, "", "   ", "grok, mistral"]) {
      expect(parseVisionOrder(bad)).toEqual(DEFAULT_VISION_ORDER);
    }
  });

  it("keeps only known vendors, and each once", () => {
    expect(parseVisionOrder("openai,grok,openai,google")).toEqual(["openai", "google"]);
  });

  it("defaults to the cheapest first", () => {
    // The order is a cost decision: gpt-5-nano is half Gemini Flash-Lite's
    // input price, and Claude several times either.
    expect(DEFAULT_VISION_ORDER[0]).toBe("openai");
    expect(DEFAULT_VISION_ORDER).not.toContain("anthropic");
  });
});

describe("describeRecipients", () => {
  /*
   * This is consent copy. It is the one place in prop that asks permission to
   * transmit something a user supplied, and it was hard-coded to one vendor —
   * so it silently became a specific false assurance the moment the chain
   * changed.
   */
  it("says the second vendor is a FALLBACK, not a second copy", () => {
    // "OpenAI and Google" would claim the image goes to two companies every
    // time. It does not.
    const text = describeRecipients(["OpenAI", "Google"]);
    expect(text).toContain("if OpenAI cannot answer");
    expect(text).not.toMatch(/OpenAI and Google/);
  });

  it("names a single vendor plainly", () => {
    expect(describeRecipients(["OpenAI"])).toBe("OpenAI’s API");
  });

  it("stays vague rather than confidently wrong when nothing is known", () => {
    // Naming the wrong company is worse than naming none.
    expect(describeRecipients([])).not.toMatch(/OpenAI|Google|Anthropic/);
  });

  it("handles a three-vendor chain", () => {
    const text = describeRecipients(["OpenAI", "Google", "Anthropic"]);
    expect(text).toBe("OpenAI’s API, or Google or Anthropic if OpenAI cannot answer");
  });
});

describe("toGeminiSchema", () => {
  it("drops additionalProperties, which Gemini rejects", () => {
    const out = toGeminiSchema({ type: "object", additionalProperties: false }) as Json;
    expect(out["additionalProperties"]).toBeUndefined();
  });

  it("drops it at every depth, not just the root", () => {
    // A nested one fails the request exactly as a top-level one does.
    const out = toGeminiSchema(READING_SCHEMA) as Json;
    const elements = (out["properties"] as Json)["elements"] as Json;
    const item = elements["items"] as Json;
    expect(item["additionalProperties"]).toBeUndefined();
    expect(((item["properties"] as Json)["term"] as Json)["type"]).toBe("STRING");
  });

  it("turns a nullable union into Gemini's nullable flag", () => {
    // Gemini has no union types; it spells the same thing with `nullable`.
    const out = toGeminiSchema({ type: ["string", "null"] }) as Json;
    expect(out["type"]).toBe("STRING");
    expect(out["nullable"]).toBe(true);
  });

  it("upper-cases types the way the OpenAPI subset spells them", () => {
    expect((toGeminiSchema({ type: "array" }) as Json)["type"]).toBe("ARRAY");
    expect((toGeminiSchema({ type: "boolean" }) as Json)["type"]).toBe("BOOLEAN");
  });

  it("keeps everything else, so a new field needs no edit here", () => {
    const out = toGeminiSchema({
      type: "string",
      description: "kept",
      enum: ["a", "b"],
      required: ["x"],
    }) as Json;
    expect(out["description"]).toBe("kept");
    expect(out["enum"]).toEqual(["a", "b"]);
    expect(out["required"]).toEqual(["x"]);
  });
});

describe("toOpenAiStrictSchema", () => {
  it("promotes every property into required", () => {
    /*
     * Strict structured output rejects a schema whose properties are not all
     * required. prop's reading schema marks `note` optional, so without this
     * the whole request fails.
     */
    const out = toOpenAiStrictSchema(READING_SCHEMA) as Json;
    const elements = (out["properties"] as Json)["elements"] as Json;
    const item = elements["items"] as Json;
    expect(item["required"]).toEqual(["term", "note", "confidence"]);
  });

  it("makes a promoted property nullable, so the meaning is unchanged", () => {
    // Otherwise promoting `note` would start demanding a value the model may
    // not have — the schema would be satisfiable only by inventing one.
    const out = toOpenAiStrictSchema(READING_SCHEMA) as Json;
    const item = ((out["properties"] as Json)["elements"] as Json)["items"] as Json;
    const note = (item["properties"] as Json)["note"] as Json;
    expect(note["type"]).toEqual(["string", "null"]);
  });

  it("leaves an already-required property alone", () => {
    const out = toOpenAiStrictSchema(READING_SCHEMA) as Json;
    const item = ((out["properties"] as Json)["elements"] as Json)["items"] as Json;
    expect(((item["properties"] as Json)["term"] as Json)["type"]).toBe("string");
  });

  it("sets additionalProperties false on every object", () => {
    const out = toOpenAiStrictSchema(READING_SCHEMA) as Json;
    const item = ((out["properties"] as Json)["elements"] as Json)["items"] as Json;
    expect(out["additionalProperties"]).toBe(false);
    expect(item["additionalProperties"]).toBe(false);
  });

  it("does not disturb an enum", () => {
    const out = toOpenAiStrictSchema(READING_SCHEMA) as Json;
    const item = ((out["properties"] as Json)["elements"] as Json)["items"] as Json;
    const confidence = (item["properties"] as Json)["confidence"] as Json;
    expect(confidence["enum"]).toEqual(["certain", "likely", "possible"]);
  });
});

describe("openAiModelFields", () => {
  it("caps reasoning on the default model, which is a reasoning model", () => {
    /*
     * THE FAILURE THIS PREVENTS looks exactly like success: on a GPT-5 model
     * `max_completion_tokens` bounds the reasoning as well as the answer, and
     * the reasoning runs first — so a request can return 200, be billed, and
     * carry no content at all. Downstream that was indistinguishable from
     * "the model looked at the logo and saw nothing".
     */
    expect(openAiModelFields(DEFAULT_VISION_MODEL.openai)).toEqual({
      reasoning_effort: "minimal",
    });
  });

  it("sends NOTHING for a model that does not take the parameter", () => {
    /*
     * A deployment can pin another model through PROP_VISION_MODEL_OPENAI, and
     * an unrecognised field is a 400 from this API rather than an ignored one.
     * Sending it unconditionally would switch the logo search off for exactly
     * the deployments that overrode the default.
     */
    for (const model of ["gpt-4o-mini", "gpt-4.1", "o4-mini", "chatgpt-4o-latest"]) {
      expect(openAiModelFields(model)).toEqual({});
    }
  });

  it("recognises the family, not one model id", () => {
    for (const model of ["gpt-5", "gpt-5-mini", "gpt-5-nano", "GPT-5-Nano"]) {
      expect(openAiModelFields(model)["reasoning_effort"]).toBe("minimal");
    }
  });
});
