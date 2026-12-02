/**
 * The four configuration states, and the one that used to be missing.
 *
 * These assert the distinction that kept accounts dark: a build with no
 * `VITE_` values must not report "no account service here" until the server has
 * actually answered, and a request that FAILED must never be reported as an
 * answer of "none".
 *
 * The module holds its answer in module scope by design — it is asked once per
 * session — so every case resets the registry and re-imports.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSupabasePublicConfig = vi.fn();

vi.mock("@/services/live/source-status", () => ({
  get getSupabasePublicConfig() {
    return getSupabasePublicConfig;
  },
}));

// These cases are about a build that carries NO configuration; a pinned
// project would answer every one of them before the server is asked.
vi.mock("../supabase-project", () => ({ PINNED_SUPABASE: undefined }));

vi.mock("@supabase/supabase-js", () => ({
  createClient: (url: string, key: string) => ({ url, key }),
}));

const load = async () => import("./client");

beforeEach(() => {
  vi.resetModules();
  getSupabasePublicConfig.mockReset();
  vi.stubGlobal("window", {});
});

describe("configuredState", () => {
  it("claims nothing before the server has been asked", async () => {
    const { configuredState } = await load();
    expect(configuredState()).toBe("checking");
  });

  it("is ready once the server supplies configuration", async () => {
    getSupabasePublicConfig.mockResolvedValue({
      url: "https://x.supabase.co",
      publishableKey: "k",
    });
    const { ensureClient, configuredState } = await load();

    expect(await ensureClient()).toBeDefined();
    expect(configuredState()).toBe("ready");
  });

  it("is absent only when the server answers that there is nothing", async () => {
    getSupabasePublicConfig.mockResolvedValue(null);
    const { ensureClient, configuredState } = await load();

    expect(await ensureClient()).toBeUndefined();
    expect(configuredState()).toBe("absent");
  });

  /*
   * THE CASE THE SPLIT EXISTS FOR. A failed lookup reported as `absent` is what
   * put "Accounts are not configured here" on screen for a deployment that has
   * them — a definite refusal produced by a question that was never answered.
   */
  it("reports a failed lookup as unreachable, never as absent", async () => {
    getSupabasePublicConfig.mockRejectedValue(new Error("network"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ensureClient, configuredState } = await load();

    expect(await ensureClient()).toBeUndefined();
    expect(configuredState()).toBe("unreachable");
    expect(configuredState()).not.toBe("absent");
  });

  it("asks again after a failure, and settles once it gets an answer", async () => {
    getSupabasePublicConfig.mockRejectedValueOnce(new Error("network"));
    getSupabasePublicConfig.mockResolvedValueOnce({
      url: "https://x.supabase.co",
      publishableKey: "k",
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ensureClient, configuredState } = await load();

    expect(await ensureClient()).toBeUndefined();
    expect(configuredState()).toBe("unreachable");

    expect(await ensureClient()).toBeDefined();
    expect(configuredState()).toBe("ready");
  });

  it("does not re-ask once told there is nothing configured", async () => {
    getSupabasePublicConfig.mockResolvedValue(null);
    const { ensureClient } = await load();

    await ensureClient();
    await ensureClient();
    await ensureClient();
    expect(getSupabasePublicConfig).toHaveBeenCalledTimes(1);
  });

  it("never builds a client while rendering on the server", async () => {
    vi.stubGlobal("window", undefined);
    const { ensureClient } = await load();

    expect(await ensureClient()).toBeUndefined();
    expect(getSupabasePublicConfig).not.toHaveBeenCalled();
  });
});

describe("concurrent callers", () => {
  /*
   * `runtimeConfig` is set only when the answer ARRIVES, so every caller that
   * starts before then used to ask again — the account page alone fired three
   * identical requests on mount. Sharing the RESULT is not enough; the promise
   * has to be the thing that is shared.
   */
  it("share one request rather than each starting their own", async () => {
    getSupabasePublicConfig.mockResolvedValue({
      url: "https://x.supabase.co",
      publishableKey: "k",
    });
    const { ensureClient } = await load();

    const [a, b, c] = await Promise.all([ensureClient(), ensureClient(), ensureClient()]);

    expect(getSupabasePublicConfig).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(b).toBe(c);
  });

  it("frees the next caller to retry after a shared failure", async () => {
    getSupabasePublicConfig.mockRejectedValueOnce(new Error("network"));
    getSupabasePublicConfig.mockResolvedValueOnce({
      url: "https://x.supabase.co",
      publishableKey: "k",
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ensureClient, configuredState } = await load();

    await Promise.all([ensureClient(), ensureClient()]);
    expect(configuredState()).toBe("unreachable");

    expect(await ensureClient()).toBeDefined();
    expect(configuredState()).toBe("ready");
  });
});
