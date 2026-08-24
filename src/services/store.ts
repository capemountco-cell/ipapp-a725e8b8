/**
 * Local persistence adapter.
 *
 * Single boundary for every write in the app. Swapping this module for a
 * database-backed implementation (server functions + Postgres) requires no UI
 * changes: the exported function signatures are the contract.
 */
import type { RecentSearch, ResearchJob, SavedProfile, ShareLink } from "@/domain/types";

const KEYS = {
  jobs: "prop.jobs.v1",
  saved: "prop.saved.v1",
  recent: "prop.recent.v1",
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

/* ---------- recent searches ---------- */

export const listRecent = () => read<RecentSearch[]>(KEYS.recent, []);

/** Two rows are the same search when they reached the same place, or asked the same thing. */
const recentKey = (entry: RecentSearch) =>
  entry.entityId ?? `q:${entry.query.trim().toLowerCase()}`;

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
  const merged: RecentSearch =
    previous && entry.query === entry.displayName ? { ...entry, query: previous.query } : entry;

  const supersededQuery = entry.entityId ? `q:${entry.query.trim().toLowerCase()}` : undefined;
  const next = [
    merged,
    ...listRecent().filter((r) => {
      const other = recentKey(r);
      return other !== key && other !== supersededQuery;
    }),
  ].slice(0, 8);
  write(KEYS.recent, next);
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
