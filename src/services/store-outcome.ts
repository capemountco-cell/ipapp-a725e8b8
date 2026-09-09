/**
 * Why a Supabase call did not happen. Pure — no I/O, no client, no browser.
 *
 * IT WAS `watch/outcome.ts` AND IT MOVED THE FIRST TIME A SECOND CALLER NEEDED
 * IT. The logo allowance draws exactly the same distinction for exactly the
 * same reason — "the counter could not be checked" covered both a request that
 * missed and a function that is not there — and writing the code list twice is
 * the defect this codebase has paid for in two logo runners, two saved-record
 * lists and two PIN pads. One rule, one module, both callers asking it.
 *
 * THE BELL HAD ONE REFUSAL FOR TWO OPPOSITE FACTS, and one of them was a
 * promise it could not keep. `applicationServerKey` and `addWatch` each
 * answered `undefined`/`false` for everything, so the screen said "Could not
 * set that up just now — try again in a moment." whether the request had merely
 * missed or the store did not exist at all. On a deployment whose migration had
 * rolled back, that sentence invited somebody to keep tapping a control that
 * could never work.
 *
 * `subscribe.ts` already draws this distinction on the BROWSER'S side — four
 * refusals, four sentences, because each means something different to the
 * person tapping. This is the same rule arriving on the server's side, and the
 * reason it is a module rather than a boolean is that the difference has to
 * survive the trip: `watch.ts` is client-reachable and may not import a
 * `.server` file even for a type, so the vocabulary both halves speak lives
 * here.
 *
 * WHAT THE READER IS TOLD IS STILL NOT THIS. § What a reader is never told
 * keeps prop's plumbing off a customer's screen, so `no-store` becomes a
 * sentence about notifications rather than about a table — it just stops
 * offering a retry that cannot help, and it reaches the operator panel intact.
 */

export type StoreProblem =
  /**
   * The request did not complete, or Postgres answered with something prop
   * could not use. Trying again may genuinely work.
   */
  | "unreachable"
  /**
   * Postgres answered, and there is no watch store here to write to — the
   * function is absent, or this key may not reach it. Retrying cannot help;
   * the operator panel is where this becomes actionable.
   */
  | "no-store";

/** A write that either happened or says why it did not. */
export type StoreOutcome = "ok" | StoreProblem;

/**
 * The codes that mean "there is nothing here to call", from PostgREST and from
 * Postgres underneath it.
 *
 * `PGRST202` is the one this was built for: PostgREST answers it when a
 * function is not in the schema cache, which is exactly what a rolled-back
 * migration leaves behind. The two `42` codes are Postgres's own, for a call
 * that reaches it; `42501` is a permission denial, which is a different cause
 * and the same consequence — no amount of tapping fixes either, and both are
 * the operator's to repair.
 */
const ABSENT_CODES = new Set(["PGRST202", "PGRST203", "PGRST301", "42883", "42P01", "42501"]);

/** Whether a Supabase error means the store is not reachable by this caller. */
export function storeMissing(error: { code?: string | null } | null | undefined): boolean {
  const code = error?.code;
  return typeof code === "string" && ABSENT_CODES.has(code);
}

/** The problem a failed Supabase call reports. */
export const problemFor = (error: { code?: string | null } | null | undefined): StoreProblem =>
  storeMissing(error) ? "no-store" : "unreachable";
