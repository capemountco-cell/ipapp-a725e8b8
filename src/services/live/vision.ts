/**
 * Which model reads an uploaded logo, and how to ask each one — the pure half.
 *
 * prop asks a vision model exactly one kind of question: "here are one or two
 * pictures, fill in this JSON schema about them". Three vendors can answer it
 * and all three want the request shaped differently, so the differences live
 * here as pure, testable transforms rather than inline in the request code.
 *
 * WHY MORE THAN ONE VENDOR. Reading an image is the only metered call in prop,
 * so its price sets whether the logo search can be offered at all. The cheapest
 * model that can do the job is therefore the right default, and a second vendor
 * behind it means an outage or a refusal at the first is a slower answer rather
 * than no answer. The order is a cost decision and it is NOT stated on screen:
 * prop does not tell a reader which companies it is built on, so a failure here
 * is reported by position — "the first provider answered 429" — and never by
 * name. See `vendor-anonymity.test.ts`.
 *
 * NOTHING CLIENT-REACHABLE IMPORTS THIS FILE, and that is what lets the vendor
 * names live in it at all. It is pure so it can be tested without a network,
 * not so it can be rendered; `credentials.server.ts` and `vision.server.ts` are
 * its only importers and the guard test holds them to that.
 *
 * THE SCHEMA IS THE SAME QUESTION FOR EVERY VENDOR. Only the dialect changes.
 * That is what makes falling back meaningful: the second model is asked the
 * same thing as the first, not a loosened version of it.
 */

/** A vendor prop can ask. */
export type VisionProvider = "openai" | "google" | "anthropic";

/**
 * Who gets asked, in order, until one answers.
 *
 * Cheapest first, which is the whole point: at the time of writing gpt-5-nano
 * is $0.05 per million input tokens against $0.10 for Gemini 2.5 Flash-Lite,
 * and Claude is several times either. Anthropic is implemented and deliberately
 * NOT in this list — the capability stays available without being paid for.
 */
export const DEFAULT_VISION_ORDER: readonly VisionProvider[] = ["openai", "google"];

/** The model each vendor is asked for, overridable per vendor by env. */
export const DEFAULT_VISION_MODEL: Record<VisionProvider, string> = {
  openai: "gpt-5-nano",
  google: "gemini-2.5-flash-lite",
  anthropic: "claude-opus-5",
};

/**
 * What to call each in the OPERATOR'S LOG, and nowhere else.
 *
 * These were "what to call each on screen". Nothing renders them now — a failed
 * attempt is reported by position — but the log line still needs the name,
 * because which key is wrong is the whole question an operator has.
 */
export const PROVIDER_LABEL: Record<VisionProvider, string> = {
  openai: "OpenAI",
  google: "Google",
  anthropic: "Anthropic",
};

const PROVIDERS: readonly VisionProvider[] = ["openai", "google", "anthropic"];

const isProvider = (value: string): value is VisionProvider =>
  (PROVIDERS as readonly string[]).includes(value);

/**
 * Reads an explicit order from configuration, e.g. `google,openai`.
 *
 * Falls back to the default rather than to an empty chain: a typo in an env var
 * must not silently switch the logo search off, which is what an empty order
 * would do — and it would present as "the model could not read this image".
 */
export function parseVisionOrder(raw: string | undefined): readonly VisionProvider[] {
  const named = (raw ?? "")
    .split(/[,\s]+/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .filter(isProvider);
  return named.length > 0 ? [...new Set(named)] : DEFAULT_VISION_ORDER;
}

/**
 * Names who an uploaded image will actually be sent to, and says the second is
 * a FALLBACK rather than a second copy.
 *
 * "OpenAI, or Google if OpenAI cannot answer" is materially different from
 * "OpenAI and Google" — one describes a chain, the other says the image goes to
 * two companies every time. On the one screen in prop that asks permission to
 * transmit an unreleased brand, that distinction is the whole point.
 *
 * With nothing configured yet it returns a vague phrase rather than a confident
 * wrong one. A consent notice naming the wrong company is worse than a vague
 * one: it is a specific false assurance.
 */
export function describeRecipients(labels: readonly string[]): string {
  if (labels.length === 0) return "prop’s vision provider";
  const [first, ...rest] = labels;
  if (rest.length === 0) return `${first}’s API`;
  return `${first}’s API, or ${rest.join(" or ")} if ${first} cannot answer`;
}

/* ---------- model dialects ---------- */

/**
 * Extra request fields for one OpenAI model.
 *
 * GPT-5 IS A REASONING FAMILY, and `max_completion_tokens` bounds the reasoning
 * tokens as well as the visible answer — with the reasoning spent FIRST. So a
 * budget sized for the answer alone comes back `finish_reason: "length"` with
 * EMPTY content: a request that succeeded, was billed, and produced nothing.
 * Downstream that is indistinguishable from "the model looked and saw nothing",
 * which is the reading prop must never invent.
 *
 * Describing a picture is not a reasoning problem, so the effort goes to the
 * floor and the budget goes to the answer. `askVision`'s caller also asks for
 * far more room than the answer needs, because the cap is billed on use.
 *
 * Sent ONLY for the family that takes the parameter. A deployment may pin a
 * different model through `PROP_VISION_MODEL_OPENAI`, and an unrecognised field
 * is a 400 from this API rather than an ignored one — so a blanket addition
 * would switch the logo search off for exactly the deployments that overrode
 * the default.
 */
export function openAiModelFields(model: string): Record<string, string> {
  return /^gpt-5/i.test(model) ? { reasoning_effort: "minimal" } : {};
}

/* ---------- schema dialects ---------- */

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  !!value && typeof value === "object" && !Array.isArray(value);

/**
 * JSON Schema → Gemini's OpenAPI subset.
 *
 * Gemini's `responseSchema` accepts a NARROWER grammar than the schema prop
 * writes, and rejects the request outright on anything outside it. Three
 * differences matter:
 *
 *  - `additionalProperties` is not part of the subset and must be dropped. It
 *    is load-bearing for the other two vendors, so it cannot simply be removed
 *    from the source schema.
 *  - A union type — `["string", "null"]` — is not supported. Gemini spells the
 *    same thing as a single type plus `nullable: true`.
 *  - Types are the OpenAPI spellings, in upper case.
 *
 * Everything else passes through, so a field added to the source schema reaches
 * Gemini without another edit here.
 */
export function toGeminiSchema(schema: unknown): unknown {
  if (!isObject(schema)) return schema;

  const out: Json = {};

  for (const [key, value] of Object.entries(schema)) {
    // Not in Gemini's grammar. Silently dropped rather than passed through,
    // which would fail the whole request.
    if (key === "additionalProperties") continue;

    if (key === "type") {
      const types = Array.isArray(value) ? value : [value];
      const concrete = types.filter((t) => t !== "null");
      if (types.length !== concrete.length) out["nullable"] = true;
      const first = concrete[0];
      out["type"] = typeof first === "string" ? first.toUpperCase() : first;
      continue;
    }

    if (key === "properties" && isObject(value)) {
      const properties: Json = {};
      for (const [name, child] of Object.entries(value)) {
        properties[name] = toGeminiSchema(child);
      }
      out["properties"] = properties;
      continue;
    }

    if (key === "items") {
      out["items"] = toGeminiSchema(value);
      continue;
    }

    out[key] = value;
  }

  return out;
}

/**
 * JSON Schema → what OpenAI's `strict: true` will accept.
 *
 * Strict structured output requires EVERY property to appear in `required`;
 * an optional field is spelled as a nullable one instead. prop's schema marks
 * `note` optional, which strict mode rejects outright — so this promotes every
 * property into `required` and unions the ones that were optional with `null`.
 *
 * The meaning is unchanged: the model still says "no note" by sending null, and
 * `normalizeReading` already reads a non-string note as absent.
 */
export function toOpenAiStrictSchema(schema: unknown): unknown {
  if (!isObject(schema)) return schema;

  const out: Json = { ...schema };

  if (isObject(schema["properties"])) {
    const properties: Json = {};
    const declared = new Set(
      Array.isArray(schema["required"]) ? (schema["required"] as unknown[]).map(String) : [],
    );

    for (const [name, child] of Object.entries(schema["properties"])) {
      const converted = toOpenAiStrictSchema(child) as Json;
      // A property that was optional becomes nullable, so promoting it into
      // `required` does not start demanding a value the model may not have.
      if (!declared.has(name) && isObject(converted) && converted["type"] !== undefined) {
        const types = Array.isArray(converted["type"]) ? converted["type"] : [converted["type"]];
        if (!types.includes("null")) converted["type"] = [...types, "null"];
      }
      properties[name] = converted;
    }

    out["properties"] = properties;
    out["required"] = Object.keys(properties);
    // Strict mode requires this on every object, not just the root.
    out["additionalProperties"] = false;
  }

  if (schema["items"] !== undefined) out["items"] = toOpenAiStrictSchema(schema["items"]);

  return out;
}
