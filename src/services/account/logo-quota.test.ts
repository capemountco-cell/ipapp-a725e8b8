import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./client", () => ({
  // Async, matching the real one: it may have to ask the server for
  // configuration when the build carried none.
  ensureClient: () => Promise.resolve(mockClient),
  getClient: () => mockClient,
  isAccountsConfigured: () => true,
}));

let mockClient: unknown;
let lastCall: { name: string; args: Record<string, unknown> } | undefined;

/** A stand-in for the Supabase client's `rpc`, capturing what was sent. */
const rpcReturning = (result: { data?: unknown; error?: unknown }) => ({
  rpc: (name: string, args: Record<string, unknown>) => {
    lastCall = { name, args };
    return Promise.resolve(result);
  },
});

const claim = (over: Record<string, unknown> = {}) => ({
  allowed: true,
  reason: null,
  globalUsed: 5,
  globalLimit: 200,
  clientUsed: 1,
  clientLimit: 5,
  ...over,
});

afterEach(() => {
  mockClient = undefined;
  lastCall = undefined;
  vi.resetModules();
});

async function claimSearch() {
  const module = await import("./logo-quota");
  return module.claimSearch();
}

describe("claimSearch", () => {
  it("allows a search when both ceilings have room", async () => {
    mockClient = rpcReturning({ data: claim() });
    const state = await claimSearch();

    expect(state.allowed).toBe(true);
    expect(state.reason).toBeUndefined();
    expect(state.globalUsed).toBe(5);
    expect(state.clientLimit).toBe(5);
  });

  it("claims through the database rather than deciding here", async () => {
    /*
     * The enforcement has to be atomic and server-side: checking a ceiling in
     * the browser and then spending is a suggestion, and a visitor holding the
     * publishable key could ignore it.
     */
    mockClient = rpcReturning({ data: claim() });
    await claimSearch();
    expect(lastCall?.name).toBe("prop_claim_logo_search");
  });

  it("refuses when the global ceiling is reached", async () => {
    mockClient = rpcReturning({
      data: claim({ allowed: false, reason: "global", globalUsed: 200 }),
    });
    const state = await claimSearch();

    expect(state.allowed).toBe(false);
    expect(state.reason).toBe("global");
  });

  it("refuses when this browser has used its share", async () => {
    mockClient = rpcReturning({
      data: claim({ allowed: false, reason: "client", clientUsed: 5 }),
    });
    const state = await claimSearch();

    expect(state.allowed).toBe(false);
    expect(state.reason).toBe("client");
  });

  it("REFUSES when the counter cannot be read, rather than assuming room", async () => {
    /*
     * The single most important behaviour in this module. Reading a failed
     * check as "plenty left" turns an outage into an unbounded bill on a
     * metered API; refusing costs a visitor one retry.
     */
    mockClient = rpcReturning({ error: { message: "network" } });
    const state = await claimSearch();

    expect(state.allowed).toBe(false);
    expect(state.reason).toBe("unavailable");
  });

  it("refuses when there is no client at all, and says it is UNCONFIGURED", async () => {
    /*
     * Distinct from a failed check, and the distinction is the point.
     *
     * Both refuse and neither spends, but one is a deployment that never had a
     * counter and the other is a counter that could not be read. Collapsing
     * them cost a long investigation: the screen said "the allowance could not
     * be checked" — sending the reader at the database — when the truth was
     * that the build carried no Supabase configuration at all.
     */
    mockClient = undefined;
    const state = await claimSearch();

    expect(state.allowed).toBe(false);
    expect(state.reason).toBe("unconfigured");
  });

  it("keeps the two refusals apart", async () => {
    mockClient = undefined;
    const unconfigured = await claimSearch();

    mockClient = rpcReturning({ error: { message: "network" } });
    const unavailable = await claimSearch();

    expect(unconfigured.reason).not.toBe(unavailable.reason);
    // Both still refuse: neither is ever read as "plenty left".
    expect(unconfigured.allowed).toBe(false);
    expect(unavailable.allowed).toBe(false);
  });

  it("refuses a malformed response rather than reading it optimistically", async () => {
    // `allowed` absent is not `allowed: true`.
    mockClient = rpcReturning({ data: { globalUsed: 1 } });
    expect((await claimSearch()).allowed).toBe(false);
  });

  it("needs no account: nothing in the call identifies a person", async () => {
    // The whole point of the global ceiling — it bounds spend without a login.
    mockClient = rpcReturning({ data: claim() });
    await claimSearch();

    const keys = Object.keys(lastCall?.args ?? {});
    expect(keys).not.toContain("user_id");
    expect(keys).not.toContain("p_user_id");
  });
});

describe("the ceilings", () => {
  it("bounds the shared total, which is what a bill is measured in", async () => {
    const { LOGO_ALLOWANCE } = await import("./logo-quota");
    expect(LOGO_ALLOWANCE.globalDaily).toBeGreaterThan(0);
    // The per-browser figure is courtesy and must sit well under the global
    // one, or a single visitor could exhaust the shared pool alone.
    expect(LOGO_ALLOWANCE.clientDaily).toBeLessThan(LOGO_ALLOWANCE.globalDaily);
  });
});
