/**
 * The two things every account-scoped table needs, in one place.
 *
 * WHY THIS EXISTS RATHER THAN A SECOND COPY. `saved-profiles.ts` was the only
 * module that synced rows to an account, so its `quietly` and `userId` helpers
 * lived inside it. `saved-records.ts` needs both, unchanged — and this codebase
 * has already paid for the alternative three times over: two logo runners, two
 * saved-record lists and two PIN pads, each pair drifting the moment one of
 * them was corrected. `quietly` in particular encodes a promise (never throw,
 * so the caller falls back to this browser) that took a real outage to get
 * right; a second spelling of it is a second chance to get it wrong.
 */
import { ensureClient } from "./client";

/**
 * Makes the promise the sync modules DOCUMENT actually true.
 *
 * They say every function returns `undefined`/`false` rather than throwing, so
 * a caller can fall back to local storage. That held for a Supabase `{ error }`
 * and not for a transport fault: supabase-js REJECTS when it cannot reach the
 * project, and the rejection escaped into whichever effect called it. A pinned
 * row is a convenience — losing the sync must never become an error on a screen
 * the reader did not ask about.
 */
export async function quietly<T>(what: string, run: () => PromiseLike<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch (error) {
    console.error(`${what}: request failed`, error);
    return undefined;
  }
}

/** The signed-in user's id, or `undefined` — which is distinct from an empty list. */
export async function userId(what: string): Promise<string | undefined> {
  const client = await ensureClient();
  if (!client) return undefined;
  const session = await quietly(what, () => client.auth.getSession());
  return session?.data.session?.user.id;
}
