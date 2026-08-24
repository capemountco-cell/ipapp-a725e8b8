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
 * 2. **It does not go through `http.server.ts`.** That module retries transient
 *    failures, and this one must never retry: a vision call is a metered POST,
 *    and a second attempt bills again for work the first may well have
 *    completed. One attempt per vendor, and a failure is reported as a failure.
 *
 * THE FALLBACK IS NOT A RETRY. Asking the next vendor is a different request to
 * a different company, made only when the first produced no usable answer at
 * all. It is bounded by the length of the order — each vendor is asked once,
 * ever, for a given call.
 *
 * NOTHING HERE LOGS A REQUEST BODY. An error object from any of these APIs can
 * carry request context, and that context includes a user's image; only the
 * message is ever printed.
 */
import {
  openAiModelFields,
  toGeminiSchema,
  toOpenAiStrictSchema,
  type VisionProvider,
} from "./vision";

/**
 * A refusal whose message is safe to put on a screen.
 *
 * THE TYPE IS THE GUARD. Only messages this module composes — a vendor's HTTP
 * status, or a fixed phrase — travel outward; anything else that throws is
 * reported as a generic failure. A raw error from `fetch` or an SDK can carry
 * request context, and for this module the request context is a user's image.
 */
class VendorRefusal extends Error {}

/** One picture, already base64-encoded. */
export interface VisionImage {
  data: string;
  mediaType: string;
}

export interface VisionRequest {
  /** Images in the order the prompt refers to them. */
  images: VisionImage[];
  prompt: string;
  /** JSON Schema the answer must satisfy. Translated per vendor. */
  schema: unknown;
  /** A name for the schema. Some vendors require one. */
  schemaName: string;
  maxTokens: number;
}

export interface VisionAnswer {
  /** Which vendor actually answered, so the screen can say so. */
  provider: VisionProvider;
  model: string;
  /** Parsed JSON matching the schema. */
  value: unknown;
}

const TIMEOUT_MS = 60_000;

/**
 * Fetches a registered drawing and inlines it.
 *
 * EVERY VENDOR IS GIVEN THE SAME BYTES, deliberately. OpenAI will fetch a
 * remote image URL and Gemini will not, so passing a URL would mean the two
 * models were asked measurably different questions — and a fallback that
 * changes the question is not a fallback. Fetching it here also turns "the
 * vendor could not reach TSDR" into an error prop can see and report.
 *
 * TSDR serves these publicly, so no credential is involved.
 */
export async function fetchDrawing(
  url: string,
  signal?: AbortSignal | undefined,
): Promise<VisionImage | undefined> {
  try {
    const response = await fetch(url, {
      signal: signal ?? AbortSignal.timeout(20_000),
      redirect: "follow",
    });
    if (!response.ok) return undefined;

    const mediaType = (response.headers.get("content-type") ?? "").split(";")[0]?.trim();
    if (!mediaType?.startsWith("image/")) return undefined;

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length === 0) return undefined;

    let binary = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return { data: btoa(binary), mediaType };
  } catch {
    return undefined;
  }
}

/** Pulls the first JSON object out of a model's text answer. */
function parseJson(text: string | undefined): unknown {
  if (!text) return undefined;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Some models wrap JSON in a fenced block despite being asked for raw JSON.
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) return undefined;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}

/* ---------- one request per vendor ---------- */

async function askOpenAi(
  request: VisionRequest,
  headers: Record<string, string>,
  model: string,
  signal?: AbortSignal | undefined,
): Promise<unknown> {
  const { openAiBaseUrl } = await import("./credentials.server");

  const response = await fetch(`${openAiBaseUrl()}/v1/chat/completions`, {
    method: "POST",
    headers,
    signal: signal ?? AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model,
      max_completion_tokens: request.maxTokens,
      // Reasoning effort for the models that take it. See `openAiModelFields`:
      // on a GPT-5 model the cap covers reasoning too, and reasoning runs
      // first, so a request can succeed and return nothing at all.
      ...openAiModelFields(model),
      response_format: {
        type: "json_schema",
        json_schema: {
          name: request.schemaName,
          // Strict mode guarantees the shape rather than merely encouraging it,
          // but demands every property be required — hence the transform.
          strict: true,
          schema: toOpenAiStrictSchema(request.schema),
        },
      },
      messages: [
        {
          role: "user",
          content: [
            ...request.images.map((image) => ({
              type: "image_url",
              image_url: { url: `data:${image.mediaType};base64,${image.data}` },
            })),
            { type: "text", text: request.prompt },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    // Status only. The body can echo the request, and the request holds an image.
    throw new VendorRefusal(`answered ${String(response.status)}`);
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  };
  const choice = body.choices?.[0];
  const value = parseJson(choice?.message?.content);

  // Named separately, because it is the one failure that looks like success:
  // 200, billed, and no answer. See `openAiModelFields`.
  if (value === undefined && choice?.finish_reason === "length") {
    throw new VendorRefusal("stopped at the token cap before writing an answer");
  }
  return value;
}

async function askGoogle(
  request: VisionRequest,
  headers: Record<string, string>,
  model: string,
  signal?: AbortSignal | undefined,
): Promise<unknown> {
  const { googleBaseUrl } = await import("./credentials.server");
  const target = `${googleBaseUrl()}/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(target, {
    method: "POST",
    // The key travels on a header, never in the query string: a URL is the part
    // of a request most likely to reach a log or a proxy trace.
    headers,
    signal: signal ?? AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            ...request.images.map((image) => ({
              inline_data: { mime_type: image.mediaType, data: image.data },
            })),
            { text: request.prompt },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: toGeminiSchema(request.schema),
        maxOutputTokens: request.maxTokens,
      },
    }),
  });

  if (!response.ok) throw new VendorRefusal(`answered ${String(response.status)}`);

  const body = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };
  const candidate = body.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const value = parseJson(parts.map((part) => part.text ?? "").join(""));

  // Gemini's own version of the same trap: a 200 whose answer was cut off, or
  // one refused by a safety filter, both arrive with no usable text.
  if (value === undefined && candidate?.finishReason && candidate.finishReason !== "STOP") {
    throw new VendorRefusal(`stopped early (${candidate.finishReason})`);
  }
  return value;
}

async function askAnthropic(
  request: VisionRequest,
  model: string,
  signal?: AbortSignal | undefined,
): Promise<unknown> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const { anthropicBaseUrl, anthropicKey } = await import("./credentials.server");

  const key = anthropicKey();
  if (!key) return undefined;

  const anthropic = new Anthropic({
    apiKey: key,
    baseURL: anthropicBaseUrl(),
    // The SDK retries twice by default, which would bill three times for one
    // upload. See the module note.
    maxRetries: 0,
    timeout: TIMEOUT_MS,
  });

  const response = await anthropic.messages.create(
    {
      model,
      max_tokens: request.maxTokens,
      // A description of a picture, not a reasoning problem. Low effort keeps
      // an upload cheap, and the schema is what holds the output's shape.
      output_config: { effort: "low" },
      tools: [
        {
          name: request.schemaName,
          description: "Record the answer.",
          input_schema: request.schema as never,
          strict: true,
        },
      ],
      tool_choice: { type: "tool", name: request.schemaName },
      messages: [
        {
          role: "user",
          content: [
            ...request.images.map((image) => ({
              type: "image" as const,
              source: {
                type: "base64" as const,
                media_type: image.mediaType as "image/png",
                data: image.data,
              },
            })),
            { type: "text" as const, text: request.prompt },
          ],
        },
      ],
    },
    { signal: signal ?? null },
  );

  const call = response.content.find((block) => block.type === "tool_use");
  return call && call.type === "tool_use" ? call.input : undefined;
}

/**
 * What came back, and — when nothing did — what each vendor said.
 *
 * `attempts` exists because "prop could not read this image" is true but
 * useless. Every distinct cause collapsed into that one sentence: no key
 * configured, a vendor answering 401, a model that spent its whole budget
 * reasoning. The reader cannot act on it and neither can anyone debugging the
 * deployment, and four rounds of investigation went into a question the server
 * already knew the answer to.
 *
 * ONLY WHAT THIS MODULE COMPOSED TRAVELS OUT. A vendor label plus its HTTP
 * status, or a fixed phrase — see `VendorRefusal`. Never a response body, never
 * a request, never a key.
 */
export interface VisionResult {
  /** Absent when no vendor answered. Never a partial or invented reading. */
  answer?: VisionAnswer;
  /** One phrase per vendor asked, in order. Empty when none is configured. */
  attempts: string[];
}

/**
 * Asks each configured vendor in turn until one gives a usable answer.
 *
 * Returns no answer when none did — never a partial or invented one. A search
 * that could not look at the image must say so; an empty result would read as
 * "prop looked and saw nothing", which is a finding prop did not make.
 */
/**
 * The vendor labels, and this is the ONLY module that holds them.
 *
 * They lived in the pure `vision.ts`, which is client-reachable, so the
 * literals shipped in the browser bundle and a screen could print one. prop
 * does not tell anybody which companies it is built on; keeping the strings on
 * the server side of the boundary is what makes that structural rather than
 * editorial. They are used for the operator's own log line and nowhere else —
 * `askVision` reports an attempt by POSITION, never by name.
 */
const PROVIDER_LABEL: Record<VisionProvider, string> = {
  openai: "OpenAI",
  google: "Google",
  anthropic: "Anthropic",
};

/**
 * "the first provider", "the second provider" — a position, never a name.
 *
 * WHAT A FAILURE MAY SAY ON SCREEN. `attempts` is the only thing that leaves
 * this module for a reader, and it used to carry the vendor label: "OpenAI
 * answered 401 and Google answered 403". prop does not tell anybody which
 * companies it is built on, so the position carries the same diagnostic weight
 * — how many were asked, and how each one failed — while naming nothing.
 *
 * The LOG keeps the label. That line goes to the operator's console, which is
 * where knowing which key is wrong is the entire point.
 */
const ORDINALS = ["the first provider", "the second provider", "the third provider"] as const;
const ordinal = (index: number): string => ORDINALS[index] ?? `provider ${String(index + 1)}`;

export async function askVision(
  request: VisionRequest,
  signal?: AbortSignal | undefined,
): Promise<VisionResult> {
  const { visionHeaders, visionModel, visionProviders } = await import("./credentials.server");
  const attempts: string[] = [];

  for (const provider of visionProviders()) {
    const headers = visionHeaders(provider);
    if (!headers) continue;
    const model = visionModel(provider);
    const label = PROVIDER_LABEL[provider];

    try {
      const value =
        provider === "openai"
          ? await askOpenAi(request, headers, model, signal)
          : provider === "google"
            ? await askGoogle(request, headers, model, signal)
            : await askAnthropic(request, model, signal);

      if (value && typeof value === "object")
        return { answer: { provider, model, value }, attempts };

      // A vendor that answered without content is treated exactly like one that
      // failed: the next is asked. An empty answer is not a reading.
      attempts.push(`${ordinal(attempts.length)} returned no answer`);
      console.error(`vision: ${label} returned no answer`);
      continue;
    } catch (error) {
      /*
       * Only a refusal this module composed is repeated. Anything else — a
       * transport failure, an SDK error — is reported generically, because such
       * an error can carry request context and here that means a user's image.
       */
      const outcome = error instanceof VendorRefusal ? error.message : "could not be reached";
      attempts.push(`${ordinal(attempts.length)} ${outcome}`);
      console.error(`vision: ${label} ${outcome}`);
    }
  }

  return { attempts };
}
