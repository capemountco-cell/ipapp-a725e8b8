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

/* ---------- share links ---------- */

export const listShares = () => read<ShareLink[]>(KEYS.shares, []);
export const getShare = (token: string) => listShares().find((s) => s.token === token);

/**
 * An opaque token.
 *
 * The old form embedded the entity id — `/share/usp:instagram-0hy3s0` — which
 * put the researched company, and prop's internal id namespace, in a URL whose
 * whole purpose is to be pasted somewhere. A share link is passed to someone
 * who is meant to open it, not read it, and the recipient learns the entity
 * from the page.
 *
 * `crypto.randomUUID` where it exists, which is everywhere prop runs; the
 * fallback keeps this working under a test runner or an old browser rather than
 * throwing at the moment a user presses Share.
 */
function shareToken(): string {
  const uuid =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return uuid.replace(/-/g, "");
}

export function createShare(entityId: string, scope: ShareLink["scope"] = "overview"): ShareLink {
  // Reused rather than reissued: pressing Share twice on one profile should
  // hand out the same link, not accumulate tokens that all resolve identically.
  const existing = listShares().find((s) => s.entityId === entityId && s.scope === scope);
  if (existing) return existing;
  const link: ShareLink = {
    token: shareToken(),
    entityId,
    scope,
    createdAt: new Date().toISOString(),
  };
  write(KEYS.shares, [link, ...listShares()]);
  return link;
}

/* ---------- manual refresh markers ---------- */

export const getRefreshedAt = (entityId: string) =>
  read<Record<string, string>>(KEYS.refreshed, {})[entityId];

export function markRefreshed(entityId: string, at = new Date().toISOString()) {
  write(KEYS.refreshed, { ...read<Record<string, string>>(KEYS.refreshed, {}), [entityId]: at });
}
