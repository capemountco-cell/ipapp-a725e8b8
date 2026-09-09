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
 * NOTHING LIMITS A VISITOR DURING THE BETA. The per-browser cap is gone and no
 * count appears on screen. What remains is one global ceiling set far above
 * ordinary use — the stop on a runaway bill, not a ration.
 *
 * WHERE THE ENFORCEMENT LIVES. In Postgres, not here. `prop_claim_logo_search`
 * checks both ceilings and records the claim in one atomic statement under
 * `security definer`, so a visitor holding the publishable key can spend an
 * allowance but cannot write a row. Anything checked only in this file would be
 * a suggestion.
 */
import { ensureClient } from "./client";
import { problemFor } from "../store-outcome";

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
   * The only bound: total searches across everyone, rolling 24 hours.
   *
   * A RUNAWAY-BILL BACKSTOP, NOT A RATIONING DEVICE, and the difference decides
   * how it is presented. It sits far above anything a person reaches by using
   * the product, so nothing on screen mentions it — a limit nobody meets is not
   * a fact a reader needs, and the refusal explains itself if it is ever hit.
   *
   * There is no per-browser cap during the beta. One existed, it was reached in
   * a single sitting of testing the feature, and a demo that runs out is worse
   * than no demo.
   */
  globalDaily: 2_000,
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
   *
   * AND `no-counter` IS THE THIRD, ADDED BECAUSE `unavailable` WAS STILL
   * COVERING TWO THINGS. Postgres answering "there is no such function" and a
   * request that never completed are opposite facts: one is fixed by trying
   * again and the other is fixed by applying a migration. `store-outcome.ts`
   * holds the code list both this and the watch store read it from, so there is
   * one definition of what an absent store looks like rather than two.
   */
  reason: "global" | "unavailable" | "no-counter" | "unconfigured" | undefined;
  globalUsed: number;
  globalLimit: number;
}

const refusal = (reason: "unavailable" | "no-counter" | "unconfigured"): AllowanceState => ({
  allowed: false,
  reason,
  globalUsed: 0,
  globalLimit: LOGO_ALLOWANCE.globalDaily,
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

/** The PostgREST code, when there is one. A timeout carries none, which is the answer. */
const errorCode = (error: { code?: string | null } | null | undefined): string =>
  typeof error?.code === "string" && error.code ? error.code : "no code";

export async function claimSearch(): Promise<AllowanceState> {
  const client = await ensureClient();
  // No project configured in this build — not a failed check. See the note on
  // `reason` for why the two must not read the same.
  if (!client) return refusal("unconfigured");

  // Only the browser key is sent. The ceilings are the function's — see
  // LOGO_ALLOWANCE for why passing them was a hole rather than a convenience.
  const claim = client.rpc("prop_claim_logo_search", { p_client_key: clientKey() ?? null });
  /*
    THE TIMEOUT CARRIES A NULL CODE, and that is the fact rather than a shape
    to satisfy the compiler: a request that never completed has no answer from
    PostgREST, so it can never read as an absent counter.
  */
  const timeout = new Promise<{ data: null; error: { code: null; message: string } }>((resolve) =>
    setTimeout(
      () => resolve({ data: null, error: { code: null, message: "timed out" } }),
      CLAIM_TIMEOUT_MS,
    ),
  );

  const { data, error } = await Promise.race([claim, timeout]);

  if (error || !data) {
    /*
      THE CODE IS LOGGED BESIDE THE MESSAGE, because the message alone is what
      sent the last investigation after the wrong system. `PGRST202` names a
      function that is not in the schema cache and nothing else does.
    */
    console.error("logo allowance check failed", errorCode(error), error?.message);
    return refusal(problemFor(error) === "no-store" ? "no-counter" : "unavailable");
  }

  const value = data as Record<string, unknown>;
  const num = (key: string, fallback: number) =>
    typeof value[key] === "number" ? (value[key] as number) : fallback;
  const reason = value["reason"];

  return {
    allowed: value["allowed"] === true,
    // Only the global ceiling refuses now. An older function body could still
    // answer "client"; that is not a state this build can act on, so it reads
    // as a plain refusal rather than being reported as a limit prop no longer
    // has.
    reason: reason === "global" ? "global" : undefined,
    globalUsed: num("globalUsed", 0),
    globalLimit: num("globalLimit", LOGO_ALLOWANCE.globalDaily),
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
