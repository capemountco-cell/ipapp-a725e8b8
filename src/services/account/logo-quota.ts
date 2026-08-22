/**
 * The logo-search allowance. No account required.
 *
 * WHY AN ALLOWANCE AT ALL, GIVEN NOTHING ELSE IN prop HAS ONE. Every other
 * search reads a public register and costs nothing. A logo search spends a
 * metered vision call to read the image and one more per candidate compared, so
 * an uncapped loop of them is an unbounded bill.
 *
 * WHY NOT A LOGIN. prop is in beta and nothing else requires one, so putting
 * the most compelling screen behind a door most visitors will not open costs
 * more than it protects. An account also bounds the wrong thing: it limits each
 * PERSON, when what needs bounding is the TOTAL. A global daily ceiling does
 * that for everyone at once, and needs no identity.
 *
 * WHERE THE ENFORCEMENT LIVES. In Postgres, not here. `prop_claim_logo_search`
 * checks both ceilings and records the claim in one atomic statement under
 * `security definer`, so a visitor holding the publishable key can spend an
 * allowance but cannot write a row. Anything checked only in this file would be
 * a suggestion.
 */
import { ensureClient } from "./client";

/**
 * The ceilings, for display only.
 *
 * THE DATABASE HOLDS THE REAL ONES AND WILL NOT ACCEPT THESE. An earlier
 * version passed them as arguments to the claim function, which made the whole
 * allowance decorative: every caller is anonymous and holds the publishable
 * key, so every caller could ask for a limit of 999999 and get it. A
 * security-definer function callable by anon must treat every argument as
 * hostile, so the limits now live in the function body where no caller can
 * reach them, and these constants exist purely so the UI has something to show
 * before the first claim comes back.
 */
export const LOGO_ALLOWANCE = {
  /**
   * The real bound: total searches across everyone, rolling 24 hours. This is
   * what makes the feature safe to leave open to anonymous visitors.
   */
  globalDaily: 200,
  /**
   * Courtesy, not security. Its key lives in the visitor's own browser and
   * clearing it resets the count. It exists so one enthusiastic user does not
   * drain the global pool in a minute — not to stop a determined one, which it
   * cannot, and the UI never claims otherwise.
   */
  clientDaily: 5,
} as const;

const CLIENT_KEY_STORAGE = "prop.logo.client";

/**
 * A random per-browser id, minted on first use.
 *
 * NOT a user and not an identifier of a person: it is a random value with no
 * meaning outside this counter, it is never joined to anything, and a visitor
 * who blocks storage simply falls under the global ceiling alone rather than
 * being refused.
 */
export function clientKey(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const existing = window.localStorage.getItem(CLIENT_KEY_STORAGE);
    if (existing) return existing;
    const minted = crypto.randomUUID();
    window.localStorage.setItem(CLIENT_KEY_STORAGE, minted);
    return minted;
  } catch {
    // Storage blocked or full. Not an error worth surfacing — the global
    // ceiling still applies, which is the one that matters.
    return undefined;
  }
}

export interface AllowanceState {
  allowed: boolean;
  /**
   * Which ceiling refused, when one did.
   *
   * `unconfigured` is kept DISTINCT from `unavailable`, and the distinction is
   * not cosmetic. Both refuse, but one is a deployment that never had a counter
   * and the other is a counter that could not be read — and collapsing them
   * cost a long investigation once, because the screen said "the allowance
   * could not be checked" when the truth was "this build has no Supabase
   * configuration at all". A refusal that cannot say which of those it is sends
   * the reader looking at the wrong system.
   */
  reason: "global" | "client" | "unavailable" | "unconfigured" | undefined;
  globalUsed: number;
  globalLimit: number;
  clientUsed: number;
  clientLimit: number;
}

const refusal = (reason: "unavailable" | "unconfigured"): AllowanceState => ({
  allowed: false,
  reason,
  globalUsed: 0,
  globalLimit: LOGO_ALLOWANCE.globalDaily,
  clientUsed: 0,
  clientLimit: LOGO_ALLOWANCE.clientDaily,
});

/**
 * Claims one search, or refuses.
 *
 * CLAIMED BEFORE THE WORK. Spend begins the moment the vision call is made, so
 * the reservation has to precede it — recording afterwards would let a burst of
 * parallel uploads all pass an empty counter. A search that then fails
 * downstream still consumes its claim, which is the right way round: an
 * allowance is cheap to waste and a bill is not.
 *
 * AN UNREADABLE COUNTER REFUSES, AND SO DOES AN UNREACHABLE ONE. Reading a
 * failed check as "plenty left" turns an outage into an unbounded bill. The
 * timeout matters as much as the error branch: a hanging request is not an
 * error, so without it a reader clicks and waits forever while the screen says
 * nothing — the worst outcome on a screen that spends money.
 */
const CLAIM_TIMEOUT_MS = 8_000;

export async function claimSearch(): Promise<AllowanceState> {
  const client = await ensureClient();
  // No project configured in this build — not a failed check. See the note on
  // `reason` for why the two must not read the same.
  if (!client) return refusal("unconfigured");

  // Only the browser key is sent. The ceilings are the function's — see
  // LOGO_ALLOWANCE for why passing them was a hole rather than a convenience.
  const claim = client.rpc("prop_claim_logo_search", { p_client_key: clientKey() ?? null });
  const timeout = new Promise<{ data: null; error: { message: string } }>((resolve) =>
    setTimeout(() => resolve({ data: null, error: { message: "timed out" } }), CLAIM_TIMEOUT_MS),
  );

  const { data, error } = await Promise.race([claim, timeout]);

  if (error || !data) {
    console.error("logo allowance check failed", error?.message);
    return refusal("unavailable");
  }

  const value = data as Record<string, unknown>;
  const num = (key: string, fallback: number) =>
    typeof value[key] === "number" ? (value[key] as number) : fallback;
  const reason = value["reason"];

  return {
    allowed: value["allowed"] === true,
    reason: reason === "global" || reason === "client" ? reason : undefined,
    globalUsed: num("globalUsed", 0),
    globalLimit: num("globalLimit", LOGO_ALLOWANCE.globalDaily),
    clientUsed: num("clientUsed", 0),
    clientLimit: num("clientLimit", LOGO_ALLOWANCE.clientDaily),
  };
}

/**
 * Notes what a claimed search actually cost.
 *
 * Observability only — the claim already happened, and this never creates a
 * row. A failure here is not worth surfacing to a reader who has their answer.
 */
export async function recordComparisons(comparisons: number): Promise<void> {
  const client = await ensureClient();
  if (!client) return;

  const { error } = await client.rpc("prop_record_logo_comparisons", {
    p_client_key: clientKey() ?? null,
    p_comparisons: Math.max(0, comparisons),
  });
  if (error) console.error("logo comparison count not recorded", error.message);
}
