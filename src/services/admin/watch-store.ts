/**
 * What the operator panel says about the watch store. Pure — the shape, the
 * empty value and the one sentence that reads it. The Supabase call lives in
 * `watch-store.server.ts`.
 *
 * WHY A PANEL FOR THIS AT ALL. The bell refused on every record, on every
 * device, and nothing anywhere could say why: a browser is told a watch did not
 * happen and deliberately not told about prop's plumbing, `check-deployment.ts`
 * may not ask because claiming the keypair is a WRITE, and the three tables
 * grant `anon` no select. So the one screen exempt from § What a reader is
 * never told is the only place this can be answered — and it was not being
 * asked. That is this codebase's oldest failure arriving at its newest feature:
 * a check that never ran.
 *
 * `claimed` IS THE FIGURE TO READ FIRST. A browser subscribes with the
 * application-server key out of `prop_push_keys`; until that row exists, no
 * device can watch anything however healthy the rest of the deployment is. It
 * is claimed by the first person to tap a bell, so `false` with endpoints at
 * zero is an untouched deployment, and `false` on a deployment where somebody
 * has certainly tapped is the store being absent.
 */

export interface WatchStoreOverview {
  /**
   * Whether the store answered at all. FALSE is not "nothing is watched" — it
   * is "no answer", which is why nothing below it may be printed as a number.
   */
  reachable: boolean;
  /** Whether the application-server keypair exists. Without it, no bell works. */
  claimed: boolean;
  /** The address the sweep posts to, learned from the first subscribe. */
  origin?: string | undefined;
  endpoints: number;
  watches: number;
  /** Watches prop has never re-read. Non-zero with a scheduled sweep is a backlog. */
  unchecked: number;
  /** Watches carrying a change. */
  changed: number;
  /**
   * Whether pg_cron holds the sweep job. UNDEFINED IS "COULD NOT TELL", never
   * "no job": pg_cron may not be installed, and reporting that as unscheduled
   * would be § Live sources rule 6 on the operator's own screen.
   */
  scheduled?: boolean | undefined;
}

/**
 * The value every failure path returns.
 *
 * Deliberately NOT zeros with `reachable: true` — that shape is the lie this
 * module exists to prevent, and it is one careless spread away at every call
 * site, so the empty value is defined once here. Same rule as `NOT_RECORDED`.
 */
export const STORE_NOT_READ: WatchStoreOverview = {
  reachable: false,
  claimed: false,
  endpoints: 0,
  watches: 0,
  unchecked: 0,
  changed: 0,
};

/**
 * What the panel says about the store, in one sentence.
 *
 * IT NAMES THE NEXT STEP AND NEVER A SETTING. An operator whose store is absent
 * needs to know that re-running the migration is the repair, because the
 * failure it causes on a phone looks like a bad minute and would otherwise be
 * chased in the app for a long time — which is exactly what happened.
 */
export function describeWatchStore(store: WatchStoreOverview | undefined): string {
  if (!store || !store.reachable) {
    return "The watch store did not answer, so this is a gap rather than a quiet one. Dashes, not zeros.";
  }
  if (!store.claimed) {
    return store.endpoints > 0
      ? "Endpoints exist with no keypair beside them, which should not be possible — the store has been written to and the key row has not."
      : "No application-server keypair has been claimed. The first person to tap a bell claims one, so this is what an untouched deployment looks like — and also what one whose tables never landed looks like. Re-running supabase/migrations/0016_prop_watches.sql settles which.";
  }
  if (store.scheduled === false) {
    return "The keypair is claimed and the sweep is not scheduled, so watches are recorded and nothing re-reads the registers. Re-running supabase/migrations/0016_prop_watches.sql schedules it.";
  }
  if (store.scheduled === undefined) {
    return "The keypair is claimed. Whether the sweep is scheduled could not be read, which is not the same as it being absent.";
  }
  return "The keypair is claimed and the sweep is scheduled. A watch is one row per browser and record, and no identifier of any kind is stored beside it.";
}
