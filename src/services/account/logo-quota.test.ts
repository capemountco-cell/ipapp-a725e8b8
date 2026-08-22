import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./client", () => ({
  getClient: () => mockClient,
  isAccountsConfigured: () => true,
}));

/** A minimal stand-in for the query builder the quota reader uses. */
let mockClient: unknown;
const rowsReturning = (result: { data?: unknown; error?: unknown }) => ({
  from: () => ({
    select: () => ({
      eq: () => ({
        gte: () => ({
          order: () => Promise.resolve(result),
        }),
      }),
    }),
    insert: () => Promise.resolve({ error: null }),
  }),
});

afterEach(() => {
  mockClient = undefined;
  vi.resetModules();
});

async function quota(userId: string) {
  const { readQuota } = await import("./logo-quota");
  return readQuota(userId);
}

describe("readQuota", () => {
  it("counts searches inside the window", async () => {
    mockClient = rowsReturning({
      data: [{ searched_at: "2026-08-01T00:00:00Z" }, { searched_at: "2026-08-02T00:00:00Z" }],
    });
    const state = await quota("user-1");

    expect(state.used).toBe(2);
    expect(state.remaining).toBe(state.limit - 2);
    expect(state.unknown).toBe(false);
  });

  it("refuses when the counter cannot be read, rather than assuming an allowance", async () => {
    /*
     * The direction this must fail in. Reading an unavailable counter as
     * "plenty left" turns an outage into an unbounded bill on a metered API;
     * refusing until it can be read costs a user one retry.
     */
    mockClient = rowsReturning({ error: { message: "network" } });
    const state = await quota("user-1");

    expect(state.unknown).toBe(true);
    expect(state.remaining).toBe(0);
  });

  it("refuses with no client at all", async () => {
    mockClient = undefined;
    const state = await quota("user-1");
    expect(state.unknown).toBe(true);
    expect(state.remaining).toBe(0);
  });

  it("refuses without a user, since there is nothing to count against", async () => {
    mockClient = rowsReturning({ data: [] });
    const state = await quota("");
    expect(state.unknown).toBe(true);
    expect(state.remaining).toBe(0);
  });

  it("never reports a negative allowance once the limit is passed", async () => {
    const { LOGO_QUOTA } = await import("./logo-quota");
    mockClient = rowsReturning({
      data: Array.from({ length: LOGO_QUOTA.searches + 5 }, () => ({
        searched_at: "2026-08-01T00:00:00Z",
      })),
    });
    const state = await quota("user-1");

    expect(state.used).toBe(LOGO_QUOTA.searches + 5);
    expect(state.remaining).toBe(0);
  });

  it("reports when the oldest counted search falls out of the window", async () => {
    const { LOGO_QUOTA } = await import("./logo-quota");
    mockClient = rowsReturning({ data: [{ searched_at: "2026-08-01T00:00:00Z" }] });
    const state = await quota("user-1");

    const expected = new Date(
      new Date("2026-08-01T00:00:00Z").getTime() + LOGO_QUOTA.windowDays * 86_400_000,
    ).toISOString();
    expect(state.resetsAt).toBe(expected);
  });
});
