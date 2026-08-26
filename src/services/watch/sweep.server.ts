/**
 * One pass over the watches that are due. Server-only.
 *
 * WHAT DRIVES IT. pg_cron, in the same Postgres the watches live in, posting to
 * `/api/watch/sweep` with the token from `prop_push_keys`. Nothing is scheduled
 * inside prop and nothing is configured: the cron job reads the address out of
 * the row that `applicationServerKey` filled in from the first request that
 * ever subscribed.
 *
 * WHY NOT A CLOUDFLARE CRON TRIGGER: the deploy is Lovable's and prop does not
 * own the worker configuration, so a schedule declared here might or might not
 * survive a publish. Postgres is a thing prop already owns end to end.
 *
 * WHY NOT A GITHUB ACTION: it would need a credential in GitHub, which is the
 * class of chore § The credential is claimed, not configured exists to remove.
 *
 * EACH PASS IS BOUNDED. A sweep re-reads at most `LIMIT.watches` records and
 * wakes at most `LIMIT.pushes` browsers, because it runs inside one request on
 * a runtime with a CPU budget — the lesson § The credential is claimed already
 * paid for once. Whatever is not reached this pass is reached on the next: the
 * queue is ordered by who was checked longest ago, so nothing starves.
 */
import { describeChange, fingerprintOf } from "./fingerprint";
import { sendWake } from "./push.server";
import {
  dueWatches,
  endpointsToWake,
  recordCheck,
  recordPushResult,
  sweepContext,
  type DueWatch,
} from "./watch.server";

export const LIMIT = {
  /** Register lookups per pass. Each is one live request. */
  watches: 25,
  /** Browsers woken per pass. */
  pushes: 100,
} as const;

export interface SweepReport {
  checked: number;
  changed: number;
  unreachable: number;
  woken: number;
  pruned: number;
}

/** What one record looks like now, or nothing when the register did not answer. */
async function reread(
  watch: DueWatch,
): Promise<{ fingerprint: string; label?: string | undefined } | undefined> {
  try {
    if (watch.kind === "mark") {
      const { lookupSerial } = await import("../live/markbase.server");
      const { canonicalize } = await import("../canonicalize");
      const found = await lookupSerial(watch.number, new Date().toISOString());
      /*
        `absent` IS AN ANSWER AND IT IS STILL NOT A CHANGE. A serial the index
        stops holding is far more likely to be a bad minute at the index than a
        record leaving the register — records do not vanish, they go dead — so
        prop declines to report it either way and simply re-checks later.
      */
      if (found.outcome !== "found") return undefined;
      const { assets } = canonicalize({
        sourceRecords: [found.record],
        owners: [],
        assignments: [],
      });
      const asset = assets[0];
      if (!asset) return undefined;
      return {
        fingerprint: fingerprintOf(asset, found.record.nativeOwnerName),
        label: asset.title || undefined,
      };
    }

    const { lookupPatentApplication } = await import("../live/uspto-patents.server");
    const { canonicalize } = await import("../canonicalize");
    const found = await lookupPatentApplication(watch.number, new Date().toISOString());
    if (found.outcome !== "found") return undefined;
    const { assets } = canonicalize({
      sourceRecords: [found.record],
      owners: [],
      assignments: [],
    });
    const asset = assets[0];
    if (!asset) return undefined;
    return {
      fingerprint: fingerprintOf(asset, found.record.nativeOwnerName),
      label: asset.title || undefined,
    };
  } catch (error) {
    console.error("watch re-read failed", error);
    return undefined;
  }
}

/**
 * Re-reads the due watches, records what moved, and wakes the browsers.
 *
 * THE SWEEP NEVER DECIDES WHAT A READER IS TOLD — Postgres does. `recordCheck`
 * hands over the new fingerprint and the sentence, and the RPC only treats it
 * as a change when there was a previous fingerprint to compare against. So a
 * FIRST successful check of a watch created before prop could read the record
 * establishes the baseline instead of announcing it as news.
 */
export async function runSweep(token: string): Promise<SweepReport | undefined> {
  const context = await sweepContext(token);
  // A bad token buys nothing at all: no context, and every RPC below refuses.
  if (!context) return undefined;

  const report: SweepReport = { checked: 0, changed: 0, unreachable: 0, woken: 0, pruned: 0 };

  const due = await dueWatches(token, LIMIT.watches);
  for (const watch of due) {
    const now = await reread(watch);
    report.checked += 1;

    if (!now) {
      report.unreachable += 1;
      // Still recorded, so the queue advances past a record prop cannot read
      // rather than jamming behind it.
      await recordCheck(token, watch.id, undefined, undefined, undefined);
      continue;
    }

    const note = describeChange(watch.fingerprint, now.fingerprint);
    if (note) report.changed += 1;
    await recordCheck(token, watch.id, now.fingerprint, note, now.label);
  }

  /*
    WOKEN AFTER EVERY CHECK, not per change, so a browser watching four records
    that all moved gets ONE wake and reads four changes out of it.
  */
  const nowSeconds = Math.floor(Date.now() / 1000);
  const endpoints = (await endpointsToWake(token)).slice(0, LIMIT.pushes);
  for (const endpoint of endpoints) {
    const outcome = await sendWake(context, endpoint, nowSeconds);
    if (outcome.ok) report.woken += 1;
    if (outcome.gone) report.pruned += 1;
    await recordPushResult(token, endpoint, outcome.ok, outcome.gone);
  }

  return report;
}
