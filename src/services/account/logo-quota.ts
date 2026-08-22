/**
 * The logo-search allowance.
 *
 * WHY THIS EXISTS AT ALL. Every other search in prop reads a public register
 * and costs nothing, so nothing else here is rationed. A logo search spends a
 * metered vision call to read the image and another for every candidate it
 * compares against, which makes one upload cost real money and a loop of them
 * cost a great deal. A ceiling is what makes the feature safe to offer.
 *
 * WHY IT IS TIED TO AN ACCOUNT. There is no honest way to ration an anonymous
 * visitor — a browser can be cleared, and anything stored there can be edited
 * by the person it is meant to limit. Signing in is the cheapest mechanism that
 * actually counts, which is why this is the one part of prop that requires one.
 *
 * The count is authoritative in the database, never here. This module reads and
 * records; the server function checks before it spends.
 */
import { getClient } from "./client";

/**
 * Searches allowed per rolling window.
 *
 * A rolling window rather than a calendar month, so an allowance cannot be
 * exhausted on the 31st and refill hours later — and so nobody has to know when
 * prop's month happens to start.
 */
export const LOGO_QUOTA = {
  searches: 20,
  windowDays: 30,
} as const;

export interface QuotaState {
  /** Searches used inside the window. */
  used: number;
  /** How many remain. Zero means the next search is refused. */
  remaining: number;
  limit: number;
  /** When the oldest counted search falls out of the window. */
  resetsAt: string | undefined;
  /** True when quota could not be read — never treated as permission. */
  unknown: boolean;
}

const windowStart = (): string =>
  new Date(Date.now() - LOGO_QUOTA.windowDays * 86_400_000).toISOString();

/**
 * What this account has left.
 *
 * A failure returns `unknown: true` with ZERO remaining, not a full allowance.
 * Reading an unavailable counter as "plenty left" is how an outage becomes an
 * unbounded bill; refusing until the counter can be read is the safe direction
 * to fail in, and the screen says why.
 */
export async function readQuota(userId: string): Promise<QuotaState> {
  const client = getClient();
  const unknown: QuotaState = {
    used: 0,
    remaining: 0,
    limit: LOGO_QUOTA.searches,
    resetsAt: undefined,
    unknown: true,
  };
  if (!client || !userId) return unknown;

  const { data, error } = await client
    .from("prop_logo_searches")
    .select("searched_at")
    .eq("user_id", userId)
    .gte("searched_at", windowStart())
    .order("searched_at", { ascending: true });

  if (error || !data) return unknown;

  const used = data.length;
  const oldest = (data[0] as { searched_at: string } | undefined)?.searched_at;

  return {
    used,
    remaining: Math.max(0, LOGO_QUOTA.searches - used),
    limit: LOGO_QUOTA.searches,
    resetsAt: oldest
      ? new Date(new Date(oldest).getTime() + LOGO_QUOTA.windowDays * 86_400_000).toISOString()
      : undefined,
    unknown: false,
  };
}

/**
 * Records a search that actually ran.
 *
 * Called AFTER the work completes, not before. A search that failed to reach
 * the model cost nothing and must not cost the user an allowance — and the
 * alternative failure, a user spending work without it being counted, is
 * bounded by the comparison cap inside the search itself.
 */
export async function recordSearch(userId: string, comparisons: number): Promise<void> {
  const client = getClient();
  if (!client || !userId) return;

  const { error } = await client
    .from("prop_logo_searches")
    .insert({ user_id: userId, comparisons: Math.max(0, comparisons) });

  if (error) console.error("logo search not recorded", error.message);
}
