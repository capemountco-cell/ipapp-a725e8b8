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
  PROVIDER_LABEL,
  toGeminiSchema,
  toOpenAiStrictSchema,
  type VisionProvider,
} from "./vision";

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
    throw new Error(`openai ${response.status}`);
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return parseJson(body.choices?.[0]?.message?.content);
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

  if (!response.ok) throw new Error(`google ${response.status}`);

  const body = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const parts = body.candidates?.[0]?.content?.parts ?? [];
  return parseJson(parts.map((part) => part.text ?? "").join(""));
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
 * Asks each configured vendor in turn until one gives a usable answer.
 *
 * Returns `undefined` when none did — never a partial or invented answer. A
 * search that could not look at the image must say so; an empty result would
 * read as "prop looked and saw nothing", which is a finding prop did not make.
 */
export async function askVision(
  request: VisionRequest,
  signal?: AbortSignal | undefined,
): Promise<VisionAnswer | undefined> {
  const { visionHeaders, visionModel, visionProviders } = await import("./credentials.server");

  for (const provider of visionProviders()) {
    const headers = visionHeaders(provider);
    if (!headers) continue;
    const model = visionModel(provider);

    try {
      const value =
        provider === "openai"
          ? await askOpenAi(request, headers, model, signal)
          : provider === "google"
            ? await askGoogle(request, headers, model, signal)
            : await askAnthropic(request, model, signal);

      if (value && typeof value === "object") return { provider, model, value };

      // A vendor that answered without content is treated exactly like one that
      // failed: the next is asked. An empty answer is not a reading.
      console.error(`vision: ${PROVIDER_LABEL[provider]} returned no usable answer`);
    } catch (error) {
      console.error(
        `vision: ${PROVIDER_LABEL[provider]} failed —`,
        error instanceof Error ? error.message : "unknown",
      );
    }
  }

  return undefined;
}
