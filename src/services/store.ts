/**
 * Local persistence adapter.
 *
 * Single boundary for every write in the app. Swapping this module for a
 * database-backed implementation (server functions + Postgres) requires no UI
 * changes: the exported function signatures are the contract.
 */
import type {
  OpenSearch,
  RecentSearch,
  ResearchJob,
  SavedProfile,
  SavedRecord,
  ShareLink,
} from "@/domain/types";
import { savedRecordKey } from "@/domain/types";
import { readIntent } from "./search-intent";

const KEYS = {
  jobs: "prop.jobs.v1",
  saved: "prop.saved.v1",
  records: "prop.records.v1",
  recent: "prop.recent.v1",
  checks: "prop.checks.v1",
  shares: "prop.shares.v1",
  refreshed: "prop.refreshed.v1",
} as const;

const canUse = () => typeof window !== "undefined" && !!window.localStorage;

/**
 * Parsed values are memoized per key so repeated reads return a stable
 * identity (required by useSyncExternalStore snapshots).
 */
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, fallback: T): T {
  if (!canUse()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value as T;
    const value = raw ? (JSON.parse(raw) as T) : fallback;
    cache.set(key, { raw, value });
    return value;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  if (!canUse()) return;
  try {
    const raw = JSON.stringify(value);
    window.localStorage.setItem(key, raw);
    cache.set(key, { raw, value });
    window.dispatchEvent(new Event("prop:store"));
  } catch {
    /* ignore quota errors */
  }
}

export function subscribe(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("prop:store", listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener("prop:store", listener);
    window.removeEventListener("storage", listener);
  };
}

/* ---------- research jobs ---------- */

export const listJobs = () => read<ResearchJob[]>(KEYS.jobs, []);
export const getJob = (id: string) => listJobs().find((j) => j.id === id);

export function putJob(job: ResearchJob) {
  const jobs = listJobs().filter((j) => j.id !== job.id);
  write(KEYS.jobs, [job, ...jobs].slice(0, 30));
  return job;
}

/**
 * Forgets one research job, or several.
 *
 * A job is a POINTER, not data: the profile behind it is re-retrieved from the
 * registers whenever it is opened, so clearing one discards a resume link and
 * nothing else. That is why this needs no confirmation step — there is nothing
 * here to lose that a search will not rebuild.
 */
export function removeJobs(ids: readonly string[]) {
  const drop = new Set(ids);
  write(
    KEYS.jobs,
    listJobs().filter((job) => !drop.has(job.id)),
  );
}

/* ---------- saved profiles ---------- */

export const listSaved = () => read<SavedProfile[]>(KEYS.saved, []);
export const isSaved = (entityId: string) => listSaved().some((s) => s.entityId === entityId);

export function saveProfile(profile: SavedProfile) {
  const next = [profile, ...listSaved().filter((s) => s.entityId !== profile.entityId)];
  write(KEYS.saved, next);
}

export function unsaveProfile(entityId: string) {
  write(
    KEYS.saved,
    listSaved().filter((s) => s.entityId !== entityId),
  );
}

/* ---------- saved records ---------- */

/**
 * ONE RECORD, KEPT — separate from the saved profiles above, because a record
 * is not an entity. See `SavedRecord` for why it is a kind and a number.
 */
export const listSavedRecords = () => read<SavedRecord[]>(KEYS.records, []);

export const isRecordSaved = (kind: SavedRecord["kind"], number: string) =>
  listSavedRecords().some((r) => savedRecordKey(r.kind, r.number) === savedRecordKey(kind, number));

/**
 * Keeps one record, or refreshes what is known about one already kept.
 *
 * The number is normalized on the way in, so the key the store de-duplicates on
 * and the key a screen asks with cannot disagree about `RE47533` and `re47533`.
 */
export function saveRecord(record: SavedRecord) {
  const entry: SavedRecord = { ...record, number: record.number.trim().toUpperCase() };
  const key = savedRecordKey(entry.kind, entry.number);
  const next = [
    entry,
    ...listSavedRecords().filter((r) => savedRecordKey(r.kind, r.number) !== key),
  ];
  write(KEYS.records, next);
}

export function unsaveRecord(kind: SavedRecord["kind"], number: string) {
  const key = savedRecordKey(kind, number);
  write(
    KEYS.records,
    listSavedRecords().filter((r) => savedRecordKey(r.kind, r.number) !== key),
  );
}

/* ---------- recent searches ---------- */

export const listRecent = () => read<RecentSearch[]>(KEYS.recent, []);

/** Two rows are the same search when they reached the same place, or asked the same thing. */
/**
 * The identity of a row.
 *
 * BY THE ENTITY WHERE THERE IS ONE, AND BY WHAT THE QUERY MEANS WHERE THERE IS
 * NOT. Keyed on the raw characters, `RE47533` and `RE47,533` were two rows for
 * one patent — the same citation written the two ways anybody writes it, side
 * by side in the history, each offering to run the search again. `readIntent`
 * already normalizes a citation to its digits, so asking it what the input
 * MEANS collapses the pair for free and without a second spelling rule to keep
 * in step with the first (invariant 5, arriving in the history list).
 *
 * It falls back to the trimmed query when the reader cannot make anything of
 * the input, which keeps a row that predates a parsing change addressable.
 */
const recentKey = (entry: RecentSearch) => {
  if (entry.entityId) return entry.entityId;
  const typed = entry.query.trim();
  try {
    const intent = readIntent(typed);
    return `q:${intent.kind}:${intent.terms.join("|").toLowerCase()}`;
  } catch {
    return `q:${typed.toLowerCase()}`;
  }
};

/**
 * A refresh keeps the query that FOUND the entity.
 *
 * `handleRefresh` on a profile has no idea what was typed to get there, so it
 * pushes the entity's own name. De-duplication is by entity, so without this
 * the refresh overwrites the original row and "searched Media Temple" — the one
 * thing that distinguishes it from the other Media Temple on the register — is
 * lost to a re-query that changed nothing about how it was found.
 *
 * DE-DUPLICATION IS BY THE ENTITY WHERE THERE IS ONE, AND BY THE QUERY WHERE
 * THERE IS NOT. Keying on the query alone is the bug this list already had
 * fixed once: "Pixate" reaches about twenty companies, so a query-keyed history
 * showed one row for two unrelated profiles. Keying on the entity alone is what
 * made a term search unrecordable at all.
 *
 * A search that LATER reaches a company also clears the row it left on the way
 * through, so one journey is one row rather than "orkut" sitting above
 * "Okutake, Stacey". The entity row wins because it is the further of the two,
 * and it still carries the query underneath.
 */
export function pushRecent(entry: RecentSearch) {
  const key = recentKey(entry);
  const previous = listRecent().find((r) => recentKey(r) === key);
  /*
    A ROW KEEPS WHAT THE NEW WRITE DOES NOT KNOW.

    Two writers reach the same row from different directions and each is missing
    something the other had. A refresh from a profile has no idea what was
    typed to get there, so it restores `query`. And `pushRecent` runs on SUBMIT
    with the subject and no job, then again when a candidate is picked with the
    job and no subject — so a straight replace dropped whichever half arrived
    first, and the row lost the one field that lets it find its research.
  */
  const merged: RecentSearch = previous
    ? {
        ...entry,
        query: entry.query === entry.displayName ? previous.query : entry.query,
        researchId: entry.researchId ?? previous.researchId,
        subject: entry.subject ?? previous.subject,
      }
    : entry;

  /*
    THE SUPERSEDED ROW IS FOUND WITH THE SAME FUNCTION, NOT A SECOND SPELLING
    OF IT. This built `q:${query}` by hand, which was the key format at the
    time — and the moment `recentKey` started keying on the READING instead,
    the two disagreed and a search that reached a company stopped clearing the
    term row it left on the way through. Invariant 5's rule in miniature: one
    definition, asked rather than reproduced.
  */
  const supersededQuery = entry.entityId ? recentKey({ ...entry, entityId: undefined }) : undefined;
  const next = [
    merged,
    ...listRecent().filter((r) => {
      const other = recentKey(r);
      return other !== key && other !== supersededQuery;
    }),
  ].slice(0, 8);
  write(KEYS.recent, next);
}

/**
 * Drops one history row.
 *
 * KEYED THE SAME WAY `pushRecent` DE-DUPLICATES, which is the only key that
 * identifies a row: by the entity where there is one and by the query where
 * there is not. Removing by query alone would take "Pixate" the company and
 * "Pixate" the term search together, and those are two different rows on
 * purpose.
 *
 * Clearing is safe without a confirmation because a row is a POINTER — the
 * search re-runs against the register, so nothing is lost that pressing it
 * again would not rebuild. Same argument the job list already makes.
 */
export function removeRecent(key: string) {
  write(
    KEYS.recent,
    listRecent().filter((entry) => recentKey(entry) !== key),
  );
}

/** The identity a screen passes back to `removeRecent`. */
export const recentIdOf = (entry: RecentSearch): string => recentKey(entry);

/* ---------- open name checks ---------- */

export const listOpenSearches = () => read<OpenSearch[]>(KEYS.checks, []);

/** The identity of a check: the same names, in any order or casing. */
const checkKey = (terms: readonly string[]) =>
  [...terms]
    .map((term) => term.trim().toLowerCase())
    .sort()
    .join("\u0000");

/**
 * Opens a name check, or returns the one already open on those names.
 *
 * DE-DUPLICATED ON THE SET OF NAMES, NOT ON THE TYPED STRING. Re-running
 * "icq, aim" after "aim, icq" is the same eight-name to-do list arrived at
 * twice, and stacking two identical cards is the defect `createResearchJob`
 * already fixed once for jobs.
 *
 * `createdAt` is NOT refreshed on a repeat, for the same reason a job's is not:
 * it is what the card reports as "unfinished for two hours", and re-running a
 * search does not make the task newer.
 */
export function openSearch(raw: string, terms: readonly string[]): OpenSearch | undefined {
  // One name is not a to-do list — it is one answer on one screen, and a card
  // for every search anybody ever ran is a column of yellow.
  if (terms.length < 2) return undefined;

  const key = checkKey(terms);
  const existing = listOpenSearches().find((check) => checkKey(check.terms) === key);
  if (existing) return existing;

  const now = Date.now();
  const check: OpenSearch = {
    id: `c-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    raw,
    terms: [...terms],
    createdAt: new Date(now).toISOString(),
  };
  write(KEYS.checks, [check, ...listOpenSearches()].slice(0, 20));
  return check;
}

/** Forgets one name check, or several. Nothing is lost that re-running will not rebuild. */
export function closeSearches(ids: readonly string[]) {
  const drop = new Set(ids);
  write(
    KEYS.checks,
    listOpenSearches().filter((check) => !drop.has(check.id)),
  );
}

/* ---------- share links (legacy, read-only) ---------- */

/**
 * NOTHING MINTS ONE OF THESE ANY MORE, and that is the point of leaving the
 * readers behind.
 *
 * A token here was written to `localStorage` and read back from `localStorage`,
 * so a `/share/{token}` link resolved only in the browser that created it — a
 * link somebody could not send to anybody. Sharing is now a short code in
 * `prop_shares` pointing at a relative path (`src/services/share/links.ts`),
 * which works on the device it arrives on.
 *
 * The minting function is GONE so a second, broken sharing path cannot be wired
 * up again by accident. The readers stay because a token already in somebody's
 * browser is a link that already worked for them, and breaking it would be a
 * regression for the one case the old design did serve.
 */
export const listShares = () => read<ShareLink[]>(KEYS.shares, []);
export const getShare = (token: string) => listShares().find((s) => s.token === token);

/* ---------- manual refresh markers ---------- */

export const getRefreshedAt = (entityId: string) =>
  read<Record<string, string>>(KEYS.refreshed, {})[entityId];

export function markRefreshed(entityId: string, at = new Date().toISOString()) {
  write(KEYS.refreshed, { ...read<Record<string, string>>(KEYS.refreshed, {}), [entityId]: at });
}
