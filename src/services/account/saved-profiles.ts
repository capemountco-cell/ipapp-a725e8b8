/**
 * Saved profiles, on the account rather than in one browser.
 *
 * The rest of the app already goes through `store.ts` for this, so the shape
 * here matches `SavedProfile` exactly and nothing above needs to know where a
 * row came from.
 *
 * A saved profile is a pointer, not a copy — the profile itself is re-retrieved
 * from the USPTO registers on every visit. That is what makes syncing safe:
 * there is no cached record set to go stale, only an entity id and the counts
 * as they stood when it was pinned.
 *
 * Every function returns `undefined`/`false` rather than throwing when accounts
 * are unconfigured or nobody is signed in, so the caller falls back to local
 * storage instead of surfacing an error for a feature the user never invoked.
 */
import type { SavedProfile } from "@/domain/types";
import { ensureClient } from "./client";

const TABLE = "prop_saved_profiles";

interface Row {
  entity_id: string;
  display_name: string;
  asset_count: number;
  last_checked_at: string | null;
  saved_at: string;
}

const toSaved = (row: Row): SavedProfile => ({
  entityId: row.entity_id,
  displayName: row.display_name,
  assetCount: row.asset_count,
  // The column is nullable because a profile can be pinned before any refresh
  // has stamped one; the domain type is not, so fall back to the save time.
  lastCheckedAt: row.last_checked_at ?? row.saved_at,
  savedAt: row.saved_at,
});

/**
 * Makes the promise this module DOCUMENTS actually true.
 *
 * The header says every function returns `undefined`/`false` rather than
 * throwing, so a caller can fall back to local storage. That held for a
 * Supabase `{ error }` and not for a transport fault: supabase-js REJECTS when
 * it cannot reach the project, and the rejection escaped into whichever effect
 * called it. A pinned profile is a convenience — losing the sync must never
 * become an error on a screen the user did not ask about.
 */
async function quietly<T>(run: () => PromiseLike<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch (error) {
    console.error("saved profiles: request failed", error);
    return undefined;
  }
}

async function userId(): Promise<string | undefined> {
  const client = await ensureClient();
  if (!client) return undefined;
  const session = await quietly(() => client.auth.getSession());
  return session?.data.session?.user.id;
}

/** `undefined` means "not signed in" — distinct from an empty list. */
export async function listRemote(): Promise<SavedProfile[] | undefined> {
  const client = await ensureClient();
  if (!client || !(await userId())) return undefined;

  const response = await quietly(() =>
    client
      .from(TABLE)
      .select("entity_id, display_name, asset_count, last_checked_at, saved_at")
      .order("saved_at", { ascending: false }),
  );
  if (!response) return undefined;
  const { data, error } = response;

  if (error) {
    console.error("saved profiles: list failed", error.message);
    return undefined;
  }
  return (data as Row[]).map(toSaved);
}

/**
 * Upsert rather than insert: saving an entity already pinned should refresh its
 * counts, not fail on the (user_id, entity_id) uniqueness constraint.
 */
export async function saveRemote(profile: SavedProfile): Promise<boolean> {
  const client = await ensureClient();
  const uid = await userId();
  if (!client || !uid) return false;

  const response = await quietly(() =>
    client.from(TABLE).upsert(
      {
        user_id: uid,
        entity_id: profile.entityId,
        display_name: profile.displayName,
        asset_count: profile.assetCount,
        last_checked_at: profile.lastCheckedAt,
        saved_at: profile.savedAt,
      },
      { onConflict: "user_id,entity_id" },
    ),
  );
  if (!response) return false;
  const { error } = response;

  if (error) {
    console.error("saved profiles: save failed", error.message);
    return false;
  }
  return true;
}

export async function removeRemote(entityId: string): Promise<boolean> {
  const client = await ensureClient();
  const uid = await userId();
  if (!client || !uid) return false;

  // RLS already restricts this to the caller's rows; the explicit user_id is
  // belt and braces, and makes the intent readable without knowing the policy.
  const response = await quietly(() =>
    client.from(TABLE).delete().eq("user_id", uid).eq("entity_id", entityId),
  );
  if (!response) return false;
  const { error } = response;

  if (error) {
    console.error("saved profiles: remove failed", error.message);
    return false;
  }
  return true;
}

/**
 * Carries anything pinned before signing in up to the account.
 *
 * Deliberately additive: it never deletes a remote row that has no local
 * counterpart, because signing in on a fresh device would otherwise wipe the
 * account's saved list to match an empty browser. Conflicts keep the remote
 * copy, which is the one that has been synced across devices.
 */
export async function mergeLocalIntoAccount(local: SavedProfile[]): Promise<SavedProfile[]> {
  const remote = await listRemote();
  if (remote === undefined) return local;

  const known = new Set(remote.map((r) => r.entityId));
  const toUpload = local.filter((entry) => !known.has(entry.entityId));
  for (const entry of toUpload) await saveRemote(entry);

  return toUpload.length > 0 ? ((await listRemote()) ?? remote) : remote;
}
