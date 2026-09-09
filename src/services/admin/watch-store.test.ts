/**
 * Guards on what the panel says about the watch store.
 *
 * The shape matters more than the arithmetic here, for the reason
 * `events.test.ts` gives one file over: a readout that prints zeros where
 * nothing could be read is § Live sources rule 6 broken by a dashboard, and on
 * this panel it would say nobody is watching anything on a deployment whose
 * store simply did not answer.
 *
 * The sentence matters too, because it is the one that has to turn a bell
 * refusing on a phone into a thing the operator can do.
 */
import { describe, expect, it } from "vitest";
import { STORE_NOT_READ, describeWatchStore, type WatchStoreOverview } from "./watch-store";

const store = (over: Partial<WatchStoreOverview> = {}): WatchStoreOverview => ({
  reachable: true,
  claimed: true,
  endpoints: 3,
  watches: 7,
  unchecked: 0,
  changed: 1,
  scheduled: true,
  ...over,
});

describe("STORE_NOT_READ", () => {
  it("is never mistakable for a store holding nothing", () => {
    // The counts are zero AND `reachable` is false. A caller that spreads this
    // and flips one flag would be printing a quiet day over a failed read.
    expect(STORE_NOT_READ.reachable).toBe(false);
    expect(STORE_NOT_READ.claimed).toBe(false);
  });

  it("leaves the schedule unknown rather than absent", () => {
    // `false` would assert pg_cron holds no job, which a failed read cannot say.
    expect(STORE_NOT_READ.scheduled).toBeUndefined();
  });
});

describe("describeWatchStore", () => {
  it("says a failed read is a gap rather than a quiet store", () => {
    expect(describeWatchStore(undefined)).toMatch(/did not answer/i);
    expect(describeWatchStore(STORE_NOT_READ)).toMatch(/gap/i);
  });

  it("names re-running the migration when no keypair has been claimed", () => {
    /*
      THE SENTENCE THIS PANEL EXISTS FOR. An unclaimed keypair is what a bell
      refusing everywhere looks like from the operator's side, and the repair is
      not in the app at all — so the sentence points at the file rather than
      leaving somebody to chase it through the client for a month.
    */
    const said = describeWatchStore(store({ claimed: false, endpoints: 0, watches: 0 }));
    expect(said).toMatch(/0016_prop_watches\.sql/);
  });

  it("flags a claimed keypair with no schedule as recorded but never re-read", () => {
    const said = describeWatchStore(store({ scheduled: false }));
    expect(said).toMatch(/not scheduled/i);
    expect(said).toMatch(/0016_prop_watches\.sql/);
  });

  it("does not report an unreadable schedule as an absent one", () => {
    const said = describeWatchStore(store({ scheduled: undefined }));
    expect(said).toMatch(/could not be read/i);
    expect(said).not.toMatch(/not scheduled/i);
  });

  it("says nothing about a repair when the store is healthy", () => {
    expect(describeWatchStore(store())).not.toMatch(/0016_prop_watches\.sql/);
  });

  it("calls out endpoints with no keypair beside them", () => {
    // Rows written with no key row is a state the schema should make
    // impossible, so it is worth saying rather than folding into "unclaimed".
    expect(describeWatchStore(store({ claimed: false, endpoints: 4 }))).toMatch(
      /should not be possible/i,
    );
  });
});
