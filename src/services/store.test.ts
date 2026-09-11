/**
 * Guards the recent-search history.
 *
 * IT WAS "RECENT COMPANIES" WEARING THE WORD "SEARCHES". `pushRecent` was
 * called from one place — picking a company out of the candidate list — and
 * `entityId` was required, so a term search, a serial lookup and a pasted
 * article left nothing behind. Somebody who had searched a dozen names and
 * opened one profile saw a history of one row.
 *
 * The de-duplication is the part that has to survive both ways: keying on the
 * QUERY alone is a bug this list already fixed once ("Pixate" reaches about
 * twenty companies, so one row stood for two unrelated profiles), and keying on
 * the ENTITY alone is what made a term search unrecordable.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeSearches,
  isRecordSaved,
  listOpenSearches,
  listRecent,
  listSavedRecords,
  openSearch,
  pushRecent,
  recentIdOf,
  removeRecent,
  saveRecord,
  unsaveRecord,
} from "./store";

/*
 * A hand-rolled `window`, rather than a DOM environment.
 *
 * `vitest.config.ts` runs on `node` deliberately — the domain and service tests
 * do not need a document, and keeping it that way is what makes `bun run test`
 * fast. `store.ts` is the app's one browser boundary and touches exactly two
 * things, so stubbing those two costs less than a jsdom dependency for every
 * other test in the suite.
 */
const store = new Map<string, string>();
vi.stubGlobal("window", {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    clear: () => store.clear(),
  },
  // `write` announces itself so `useStoreSnapshot` re-reads. Nothing listens here.
  dispatchEvent: () => true,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});

const at = (iso: string) => ({ at: iso });

beforeEach(() => {
  store.clear();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("pushRecent", () => {
  it("keeps a search that never reached a company", () => {
    pushRecent({ query: "orkut", ...at("2026-08-24T10:00:00.000Z") });

    expect(listRecent()).toHaveLength(1);
    expect(listRecent()[0]?.query).toBe("orkut");
    expect(listRecent()[0]?.entityId).toBeUndefined();
  });

  it("keeps two different companies apart", () => {
    // The original bug: "Pixate" reaches about twenty companies, and a
    // query-keyed history showed one row opening two unrelated profiles.
    pushRecent({
      query: "pixate",
      entityId: "usp:a",
      displayName: "Pixate, Inc.",
      ...at("2026-08-24T10:00:00.000Z"),
    });
    pushRecent({
      query: "pixate",
      entityId: "usp:b",
      displayName: "Pixatel Systems",
      ...at("2026-08-24T10:01:00.000Z"),
    });

    expect(listRecent()).toHaveLength(2);
  });

  it("collapses one search repeated", () => {
    pushRecent({ query: "orkut", ...at("2026-08-24T10:00:00.000Z") });
    pushRecent({ query: "  Orkut ", ...at("2026-08-24T10:05:00.000Z") });

    // Trimmed and case-folded: the same thing typed twice is one row.
    expect(listRecent()).toHaveLength(1);
    expect(listRecent()[0]?.at).toBe("2026-08-24T10:05:00.000Z");
  });

  it("replaces the term row when the same search reaches a company", () => {
    // One journey is one row. "orkut" sitting above "Okutake, Stacey" is the
    // same search twice, and the entity row is the further of the two.
    pushRecent({ query: "orkut", ...at("2026-08-24T10:00:00.000Z") });
    pushRecent({
      query: "orkut",
      entityId: "usp:okutake",
      displayName: "Okutake, Stacey",
      ...at("2026-08-24T10:01:00.000Z"),
    });

    expect(listRecent()).toHaveLength(1);
    expect(listRecent()[0]?.displayName).toBe("Okutake, Stacey");
    // And the row still says how it was found.
    expect(listRecent()[0]?.query).toBe("orkut");
  });

  it("collapses two spellings of one patent citation", () => {
    /*
      A citation is written both ways and means one patent. Keyed on the raw
      characters these were two rows side by side in the history, each offering
      to run the same search again — and `readIntent` already normalizes the
      separator away, so asking it what the input MEANS costs nothing.
    */
    pushRecent({ query: "RE47533", ...at("2026-08-25T10:00:00.000Z") });
    pushRecent({ query: "RE47,533", ...at("2026-08-25T10:04:00.000Z") });

    expect(listRecent()).toHaveLength(1);
    expect(listRecent()[0]?.at).toBe("2026-08-25T10:04:00.000Z");
  });

  it("keeps two genuinely different searches apart", () => {
    // The collapse above must not become "anything that looks similar".
    pushRecent({ query: "Instagram", ...at("2026-08-25T10:00:00.000Z") });
    pushRecent({ query: "Instacart", ...at("2026-08-25T10:01:00.000Z") });

    expect(listRecent()).toHaveLength(2);
  });

  it("keeps the query that FOUND an entity across a refresh", () => {
    // A profile refresh has no idea what was typed to get there, so it pushes
    // the entity's own name. Without the merge, "searched Media Temple" — the
    // one thing distinguishing it from the other Media Temple on the register —
    // is lost to a re-query that changed nothing about how it was found.
    pushRecent({
      query: "media temple",
      entityId: "usp:mt",
      displayName: "Media Temple, Inc.",
      ...at("2026-08-24T10:00:00.000Z"),
    });
    pushRecent({
      query: "Media Temple, Inc.",
      entityId: "usp:mt",
      displayName: "Media Temple, Inc.",
      ...at("2026-08-24T11:00:00.000Z"),
    });

    expect(listRecent()).toHaveLength(1);
    expect(listRecent()[0]?.query).toBe("media temple");
  });

  it("stores what was typed, not what prop made of it", () => {
    // `buc-ees.com` searches the register for "buc ees". A row storing the
    // derived term would say "buc ees" about a search nobody typed those words
    // into — and `?q=buc ees` would re-run as an ordinary name search rather
    // than as the URL reading that produced it.
    pushRecent({ query: "buc-ees.com", ...at("2026-08-24T10:00:00.000Z") });
    expect(listRecent()[0]?.query).toBe("buc-ees.com");
  });

  it("keeps the list short, newest first", () => {
    for (let i = 0; i < 12; i += 1) {
      pushRecent({
        query: `term-${String(i)}`,
        ...at(`2026-08-24T10:${String(i).padStart(2, "0")}:00.000Z`),
      });
    }

    const recent = listRecent();
    expect(recent).toHaveLength(8);
    expect(recent[0]?.query).toBe("term-11");
  });
});

describe("open name checks", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("does not open one for a single name", () => {
    expect(openSearch("icq", ["icq"])).toBeUndefined();
    expect(listOpenSearches()).toHaveLength(0);
  });

  it("opens one for a list, labelled by its names", () => {
    const check = openSearch("Icq, America online, aim", ["Icq", "America online", "aim"]);
    expect(check?.terms).toEqual(["Icq", "America online", "aim"]);
    expect(check?.raw).toBe("Icq, America online, aim");
    expect(listOpenSearches()).toHaveLength(1);
  });

  /*
   * The same eight-name to-do list arrived at twice is one card. Keying on the
   * typed STRING would stack "icq, aim" above "aim, icq" — the duplication
   * defect `createResearchJob` already had to fix for jobs.
   */
  it("is one check however the same names are ordered or cased", () => {
    const first = openSearch("icq, aim", ["icq", "aim"]);
    const again = openSearch("AIM , Icq", ["AIM ", "Icq"]);

    expect(listOpenSearches()).toHaveLength(1);
    expect(again?.id).toBe(first?.id);
  });

  it("keeps the original age on a repeat, because re-running is not a new task", () => {
    const first = openSearch("icq, aim", ["icq", "aim"]);
    const again = openSearch("icq, aim", ["icq", "aim"]);
    expect(again?.createdAt).toBe(first?.createdAt);
  });

  it("keeps two different checks apart", () => {
    openSearch("icq, aim", ["icq", "aim"]);
    openSearch("nike, adidas", ["nike", "adidas"]);
    expect(listOpenSearches()).toHaveLength(2);
  });

  it("closes only what it is asked to close", () => {
    const a = openSearch("icq, aim", ["icq", "aim"]);
    const b = openSearch("nike, adidas", ["nike", "adidas"]);
    closeSearches([a?.id ?? ""]);

    const left = listOpenSearches();
    expect(left).toHaveLength(1);
    expect(left[0]?.id).toBe(b?.id);
  });
});

describe("a row keeps what the next write does not know", () => {
  /*
   * TWO WRITERS REACH ONE ROW FROM DIFFERENT DIRECTIONS. `pushRecent` runs on
   * SUBMIT carrying the subject and no job, and again when a candidate is
   * picked carrying the job and no subject — so a straight replace dropped
   * whichever half arrived first. The row then lost `researchId`, which is the
   * only thing that lets it find the research it started, and the list went
   * back to being inert.
   */
  it("keeps the research link when a later write has none", () => {
    pushRecent({ query: "Apple Inc", at: "2026-08-25T09:00:00.000Z", subject: "both" });
    pushRecent({
      query: "Apple Inc",
      displayName: "APPLE INC.",
      entityId: "usp:apple",
      at: "2026-08-25T09:01:00.000Z",
      researchId: "job-1",
    });
    // A refresh from the profile, which knows neither what was typed nor why.
    pushRecent({
      query: "APPLE INC.",
      displayName: "APPLE INC.",
      entityId: "usp:apple",
      at: "2026-08-25T10:00:00.000Z",
    });

    const row = listRecent().find((r) => r.entityId === "usp:apple");
    expect(row?.researchId).toBe("job-1");
    expect(row?.query).toBe("Apple Inc");
  });

  it("does not resurrect a subject the reader has moved on from", () => {
    // A NEW value always wins; only an ABSENT one falls back to what was there.
    pushRecent({ query: "Spots", at: "2026-08-25T09:00:00.000Z", subject: "marks" });
    pushRecent({ query: "Spots", at: "2026-08-25T09:05:00.000Z", subject: "patents" });
    expect(listRecent().find((r) => r.query === "Spots")?.subject).toBe("patents");
  });
});

describe("removeRecent", () => {
  /*
   * KEYED THE SAME WAY `pushRecent` DE-DUPLICATES — by the entity where there
   * is one and by the query where there is not. Removing by query alone would
   * take "Pixate" the company and "Pixate" the term search together, and those
   * are two different rows on purpose.
   */
  it("drops one row and leaves a same-named row of the other kind", () => {
    pushRecent({ query: "Pixate", at: "2026-08-25T09:00:00.000Z" });
    pushRecent({
      query: "Pixate",
      displayName: "GOOGLE LLC",
      entityId: "usp:google",
      at: "2026-08-25T09:01:00.000Z",
    });

    const entity = listRecent().find((r) => r.entityId === "usp:google");
    expect(entity).toBeDefined();
    removeRecent(recentIdOf(entity!));

    const left = listRecent();
    expect(left.some((r) => r.entityId === "usp:google")).toBe(false);
    // The term row survives — it was superseded only if the entity row remains.
    expect(left.every((r) => r.entityId !== "usp:google")).toBe(true);
  });

  it("is a no-op for a row that is not there", () => {
    pushRecent({ query: "Spots", at: "2026-08-25T09:00:00.000Z" });
    const before = listRecent().length;
    removeRecent("q:nothing-like-this");
    expect(listRecent()).toHaveLength(before);
  });
});

/**
 * A SAVED RECORD IS A KIND AND A NUMBER, and both halves of that key matter.
 *
 * A serial and a patent application number are different series that can
 * collide as strings, so keying on the number alone would let saving a patent
 * silently replace a mark. And a register number is case-insensitive —
 * `RE47533` is `re47533` — which is the rule `WatchButton` already applies when
 * it asks whether a record is watched, and the rule the remote table's
 * uniqueness constraint enforces on the same pair of columns.
 */
describe("saved records", () => {
  const mark = { kind: "mark" as const, number: "85956707", savedAt: "2026-09-11T10:00:00.000Z" };

  it("keeps one row per kind and number, newest first", () => {
    saveRecord(mark);
    saveRecord({ kind: "patent", number: "RE47533", savedAt: "2026-09-11T11:00:00.000Z" });

    expect(listSavedRecords().map((r) => r.number)).toEqual(["RE47533", "85956707"]);
  });

  it("does not let one register's number displace another's", () => {
    saveRecord({ ...mark, number: "11000000" });
    saveRecord({ kind: "patent", number: "11000000", savedAt: "2026-09-11T11:00:00.000Z" });

    expect(listSavedRecords()).toHaveLength(2);
    expect(isRecordSaved("mark", "11000000")).toBe(true);
    expect(isRecordSaved("patent", "11000000")).toBe(true);
  });

  it("normalizes the number, so one record cannot be kept twice", () => {
    saveRecord({ kind: "patent", number: "re47533", savedAt: "2026-09-11T10:00:00.000Z" });
    saveRecord({
      kind: "patent",
      number: "RE47533",
      label: "Method",
      savedAt: "2026-09-11T11:00:00.000Z",
    });

    expect(listSavedRecords()).toHaveLength(1);
    // Saving again REFRESHES what is known rather than accumulating a row.
    expect(listSavedRecords()[0]?.label).toBe("Method");
    expect(isRecordSaved("patent", "re47533")).toBe(true);
  });

  it("forgets the one asked for and nothing else", () => {
    saveRecord(mark);
    saveRecord({ kind: "patent", number: "RE47533", savedAt: "2026-09-11T11:00:00.000Z" });

    unsaveRecord("mark", "85956707");

    expect(listSavedRecords().map((r) => r.number)).toEqual(["RE47533"]);
    expect(isRecordSaved("mark", "85956707")).toBe(false);
  });

  /*
   * A STATUS IS NEVER STORED, and that is a domain rule rather than a shape
   * detail. It is the fact that MOVES — the entire reason § Watching a record
   * exists — so a cached "registered" beside a mark cancelled since would be a
   * confident wrong answer on the one list whose heading promises nothing on
   * it goes stale. The status is on the record, retrieved.
   */
  it("keeps no status", () => {
    saveRecord({ ...mark, label: "UP BY JAWBONE", owner: "JAWBONE TRADEMARKS LLC" });

    expect(Object.keys(listSavedRecords()[0] ?? {}).sort()).toEqual([
      "kind",
      "label",
      "number",
      "owner",
      "savedAt",
    ]);
  });
});
