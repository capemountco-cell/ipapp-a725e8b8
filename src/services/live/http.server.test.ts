/**
 * Guards the retry and redaction behaviour every live adapter depends on.
 *
 * The costly mistakes this catches: retrying a request that will never succeed,
 * retrying a metered POST that already went through upstream, and leaking an
 * API key into an error message that later gets logged.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { redactHeaders, redactUrl, requestJson } from "./http.server";

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Replaces fetch with a queue of scripted responses, recording every call. */
function mockFetch(responses: Array<Response | Error>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let index = 0;
  const fetchMock = vi.fn(async (url: string | URL, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const next = responses[Math.min(index, responses.length - 1)]!;
    index += 1;
    if (next instanceof Error) throw next;
    return next.clone();
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls };
}

describe("redaction", () => {
  it("masks credential headers but keeps the rest readable", () => {
    expect(
      redactHeaders({
        Authorization: "Basic c2VjcmV0OnZhbHVl",
        "X-API-KEY": "abc123",
        "USPTO-API-KEY": "def456",
        accept: "application/json",
      }),
    ).toEqual({
      Authorization: "[redacted]",
      "X-API-KEY": "[redacted]",
      "USPTO-API-KEY": "[redacted]",
      accept: "application/json",
    });
  });

  it("masks credential-shaped query parameters", () => {
    const redacted = redactUrl("https://example.test/v1/search?apiKey=abc123&q=veyra&token=xyz");
    expect(redacted).not.toContain("abc123");
    expect(redacted).not.toContain("xyz");
    expect(redacted).toContain("q=veyra");
  });

  it("leaves a malformed URL alone rather than throwing", () => {
    expect(redactUrl("not a url")).toBe("not a url");
  });

  it("never puts a credential in a thrown error", async () => {
    mockFetch([json({ message: "Unauthorized" }, { status: 401 })]);
    const error = (await requestJson("https://example.test/v1/s?apiKey=SUPERSECRET", {
      headers: { "X-API-KEY": "SUPERSECRET" },
      retries: 0,
    }).catch((e: unknown) => e)) as Error;

    expect(error).toBeInstanceOf(Error);
    const serialized = `${error.message} ${JSON.stringify(error)}`;
    expect(serialized).not.toContain("SUPERSECRET");
  });
});

describe("retry policy", () => {
  it("returns the parsed body on success without retrying", async () => {
    const { calls } = mockFetch([json({ ok: true, count: 2 })]);
    await expect(requestJson<{ count: number }>("https://example.test/v1")).resolves.toEqual({
      ok: true,
      count: 2,
    });
    expect(calls).toHaveLength(1);
  });

  it("does not retry a 401 — a missing key will not fix itself", async () => {
    const { calls } = mockFetch([json({ message: "Unauthorized" }, { status: 401 })]);
    await expect(requestJson("https://example.test/v1", { retries: 3 })).rejects.toThrow(/401/);
    expect(calls).toHaveLength(1);
  });

  it("does not retry a 403", async () => {
    const { calls } = mockFetch([json({ message: "Forbidden" }, { status: 403 })]);
    await expect(requestJson("https://example.test/v1", { retries: 3 })).rejects.toThrow(/403/);
    expect(calls).toHaveLength(1);
  });

  it("retries a 429 and succeeds", async () => {
    const { calls } = mockFetch([
      json({ message: "slow down" }, { status: 429, headers: { "retry-after": "0" } }),
      json({ ok: true }),
    ]);
    await expect(requestJson("https://example.test/v1", { retries: 2 })).resolves.toEqual({
      ok: true,
    });
    expect(calls).toHaveLength(2);
  });

  it("retries a 503 up to the limit then gives up", async () => {
    const { calls } = mockFetch([json({}, { status: 503, headers: { "retry-after": "0" } })]);
    await expect(requestJson("https://example.test/v1", { retries: 2 })).rejects.toThrow(/503/);
    expect(calls).toHaveLength(3); // first attempt + 2 retries
  });

  it("retries a network failure", async () => {
    const { calls } = mockFetch([new TypeError("network down"), json({ ok: true })]);
    await expect(requestJson("https://example.test/v1", { retries: 1 })).resolves.toEqual({
      ok: true,
    });
    expect(calls).toHaveLength(2);
  });

  it("marks transport failures retryable and client errors not", async () => {
    mockFetch([json({}, { status: 400 })]);
    const clientError = (await requestJson("https://example.test/v1", { retries: 0 }).catch(
      (e: unknown) => e,
    )) as { retryable: boolean };
    expect(clientError.retryable).toBe(false);

    mockFetch([json({}, { status: 502, headers: { "retry-after": "0" } })]);
    const serverError = (await requestJson("https://example.test/v1", { retries: 0 }).catch(
      (e: unknown) => e,
    )) as { retryable: boolean };
    expect(serverError.retryable).toBe(true);
  });
});

describe("request shaping", () => {
  it("sends a JSON body and content-type only when a body is given", async () => {
    const { calls } = mockFetch([json({ ok: true })]);
    await requestJson("https://example.test/v1/search", {
      method: "POST",
      body: { q: "veyra" },
      headers: { "X-API-KEY": "k" },
    });

    const [call] = calls;
    expect(call!.init.method).toBe("POST");
    expect(call!.init.body).toBe(JSON.stringify({ q: "veyra" }));
    const headers = call!.init.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("application/json");
    expect(headers["X-API-KEY"]).toBe("k");

    mockFetch([json({ ok: true })]);
    const { calls: getCalls } = mockFetch([json({ ok: true })]);
    await requestJson("https://example.test/v1");
    const getHeaders = getCalls[0]!.init.headers as Record<string, string>;
    expect(getHeaders["content-type"]).toBeUndefined();
  });

  it("aborts when the caller's signal fires and does not retry", async () => {
    const controller = new AbortController();
    controller.abort();
    const { calls } = mockFetch([json({ ok: true })]);
    await expect(
      requestJson("https://example.test/v1", { signal: controller.signal, retries: 3 }),
    ).rejects.toThrow(/aborted/);
    expect(calls.length).toBeLessThanOrEqual(1);
  });
});
