/**
 * What travels out of a failed vision call.
 *
 * TWO PROPERTIES ARE LOAD-BEARING HERE and neither is visible by reading the
 * happy path.
 *
 * 1. A failure NAMES ITSELF. Every distinct cause used to collapse into "prop
 *    could not read this image", which is true and useless — it points the
 *    reader at their picture when the cause was a missing key or a model that
 *    spent its whole budget reasoning.
 * 2. A failure names itself SAFELY. This is the one module in prop that
 *    transmits user content, so an error object here can carry a user's image
 *    in its request context. Only phrases this code composed may reach a
 *    screen; anything else is reported generically.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { askVision } from "./vision.server";

const REQUEST = {
  images: [{ data: "AAAA", mediaType: "image/png" }],
  prompt: "describe it",
  schema: { type: "object", properties: {}, required: [] },
  schemaName: "record_reading",
  maxTokens: 8_000,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** One vendor configured, so the chain is exactly one request long. */
function onlyOpenAi() {
  vi.stubEnv("PROP_VISION_ORDER", "openai");
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("askVision", () => {
  it("returns the answer when a vendor gives one", async () => {
    onlyOpenAi();
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(json({ choices: [{ message: { content: '{"summary":"a beaver"}' } }] })),
      ),
    );

    const { answer, attempts } = await askVision(REQUEST);

    expect(answer?.provider).toBe("openai");
    expect(answer?.value).toEqual({ summary: "a beaver" });
    expect(attempts).toEqual([]);
  });

  /*
   * BY POSITION, NEVER BY NAME. These read "OpenAI answered 401" once. prop
   * does not tell a reader which companies it is built on, and the ordinal
   * carries the same diagnostic weight — how many were asked, and how each one
   * failed. The vendor label survives only in the operator's log line.
   */
  it("reports a provider's STATUS, and nothing from its body", async () => {
    /*
     * The body of an error from this API can echo the request back, and the
     * request holds a user's image. The status is the whole of what is safe and
     * the whole of what is useful.
     */
    onlyOpenAi();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(json({ error: { message: "your image of SECRET-BRAND" } }, 401))),
    );

    const { answer, attempts } = await askVision(REQUEST);

    expect(answer).toBeUndefined();
    expect(attempts).toEqual(["the first provider answered 401"]);
    expect(attempts.join(" ")).not.toContain("SECRET-BRAND");
  });

  it("NAMES the 200 that carries no answer, which is the failure that looks like success", async () => {
    /*
     * A reasoning model spends `max_completion_tokens` on reasoning first. Run
     * out and the call returns 200, is billed, and carries empty content — and
     * for a long time that reached the screen as "prop could not read this
     * image", pointing at the picture.
     */
    onlyOpenAi();
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(json({ choices: [{ message: { content: "" }, finish_reason: "length" }] })),
      ),
    );

    const { attempts } = await askVision(REQUEST);
    expect(attempts).toEqual([
      "the first provider stopped at the token cap before writing an answer",
    ]);
  });

  it("does not repeat a raw transport error, which can carry request context", async () => {
    onlyOpenAi();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("connect ECONNREFUSED — body: <the user's image>"))),
    );

    const { attempts } = await askVision(REQUEST);

    expect(attempts).toEqual(["the first provider could not be reached"]);
    expect(attempts.join(" ")).not.toContain("image");
  });

  it("asks the next vendor when the first cannot answer, and keeps BOTH reasons", async () => {
    // The fallback is not a retry: a different company, asked once. Each
    // vendor's answer is kept so the screen can say what actually happened.
    vi.stubEnv("PROP_VISION_ORDER", "openai,google");
    vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
    vi.stubEnv("GEMINI_API_KEY", "test-not-a-real-key");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({}, 429))
      .mockResolvedValueOnce(
        json({ candidates: [{ content: { parts: [{ text: '{"summary":"a beaver"}' }] } }] }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { answer, attempts } = await askVision(REQUEST);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(answer?.provider).toBe("google");
    expect(attempts).toEqual(["the first provider answered 429"]);
  });

  it("asks each vendor ONCE, ever — a metered POST is never repeated", async () => {
    vi.stubEnv("PROP_VISION_ORDER", "openai,google");
    vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
    vi.stubEnv("GEMINI_API_KEY", "test-not-a-real-key");
    const fetchMock = vi.fn(() => Promise.resolve(json({}, 500)));
    vi.stubGlobal("fetch", fetchMock);

    const { answer, attempts } = await askVision(REQUEST);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(answer).toBeUndefined();
    expect(attempts).toEqual([
      "the first provider answered 500",
      "the second provider answered 500",
    ]);
  });

  it("returns no attempts at all when nothing is configured", async () => {
    /*
     * Distinct from every vendor refusing, and the caller renders them
     * differently: one is a deployment with no vision provider, the other is an
     * outage. Collapsing them is what made the last investigation long.
     */
    vi.stubEnv("PROP_VISION_ORDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { answer, attempts } = await askVision(REQUEST);

    expect(answer).toBeUndefined();
    expect(attempts).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the reasoning cap to a GPT-5 model", async () => {
    onlyOpenAi();
    let sent: Record<string, unknown> = {};
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string | URL, init: RequestInit = {}) => {
        sent = JSON.parse(String(init.body)) as Record<string, unknown>;
        return Promise.resolve(json({ choices: [{ message: { content: "{}" } }] }));
      }),
    );

    await askVision(REQUEST);

    expect(sent["model"]).toMatch(/^gpt-5/);
    expect(sent["reasoning_effort"]).toBe("minimal");
    expect(sent["max_completion_tokens"]).toBe(8_000);
  });
});
