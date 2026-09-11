/**
 * Saved records, on the account rather than in one browser.
 *
 * The mirror of `saved-profiles.ts` for the other thing a reader can keep — a
 * single register record rather than a company — and it shares that module's
 * two helpers rather than re-spelling them (see `rows.ts`).
 *
 * A saved record is a POINTER, not a copy: a kind and a number, put back to the
 * register whenever the row is opened. That is what makes syncing it safe.
 * There is deliberately no status column, because a status is the fact that
 * MOVES, and a stale one carried between devices would be a wrong answer
 * arriving twice as confidently.
 *
 * Every function returns `undefined`/`false` rather than throwing when accounts
 * are unconfigured or nobody is signed in, so the caller falls back to local
 * storage instead of surfacing an error for a feature nobody invoked.
 */
import type { SavedRecord } from "@/domain/types";
import { savedRecordKey } from "@/domain/types";
import { ensureClient } from "./client";
import { quietly as quietlyRow, userId as accountUserId } from "./rows";

const TABLE = "prop_saved_records";
const WHAT = "saved records";

const quietly = <T>(run: () => PromiseLike<T>) => quietlyRow(WHAT, run);
const userId = () => accountUserId(WHAT);

interface Row {
  kind: string;
  number: string;
  label: string | null;
  owner_name: string | null;
  saved_at: string;
}

/**
 * A row the table's own check constraint cannot produce is dropped rather than
 * coerced. `kind` decides which register the row is re-asked of, so guessing at
 * an unrecognised one would put a mark's serial to the patent register — and
 * § Live sources rule 9 already says never invent a value the source did not
 * supply: drop the row and move on.
 */
const toSaved = (row: Row): SavedRecord | undefined =>
  row.kind === "mark" || row.kind === "patent"
    ? {
        kind: row.kind,
        number: row.number,
        label: row.label ?? undefined,
        owner: row.owner_name ?? undefined,
        savedAt: row.saved_at,
      }
    : undefined;

const COLUMNS = "kind, number, label, owner_name, saved_at";

/** `undefined` means "not signed in" — distinct from an empty list. */
export async function listRemote(): Promise<SavedRecord[] | undefined> {
  const client = await ensureClient();
  if (!client || !(await userId())) return undefined;

  const response = await quietly(() =>
    client.from(TABLE).select(COLUMNS).order("saved_at", { ascending: false }),
  );
  if (!response) return undefined;
  const { data, error } = response;

  if (error) {
    console.error("saved records: list failed", error.message);
    return undefined;
  }
  return (data as Row[]).map(toSaved).filter((entry): entry is SavedRecord => !!entry);
}

/**
 * Upsert rather than insert: saving a record already kept should refresh its
 * label, not fail on the (user_id, kind, number) uniqueness constraint — which
 * is the same pair `savedRecordKey` spells, so the two cannot disagree about
 * what "already kept" means.
 */
export async function saveRemote(record: SavedRecord): Promise<boolean> {
  const client = await ensureClient();
  const uid = await userId();
  if (!client || !uid) return false;

  const response = await quietly(() =>
    client.from(TABLE).upsert(
      {
        user_id: uid,
        kind: record.kind,
        number: record.number,
        label: record.label ?? null,
        owner_name: record.owner ?? null,
        saved_at: record.savedAt,
      },
      { onConflict: "user_id,kind,number" },
    ),
  );
  if (!response) return false;
  const { error } = response;

  if (error) {
    console.error("saved records: save failed", error.message);
    return false;
  }
  return true;
}

export async function removeRemote(kind: SavedRecord["kind"], number: string): Promise<boolean> {
  const client = await ensureClient();
  const uid = await userId();
  if (!client || !uid) return false;

  // RLS already restricts this to the caller's rows; the explicit user_id is
  // belt and braces, and makes the intent readable without knowing the policy.
  const response = await quietly(() =>
    client.from(TABLE).delete().eq("user_id", uid).eq("kind", kind).eq("number", number),
  );
  if (!response) return false;
  const { error } = response;

  if (error) {
    console.error("saved records: remove failed", error.message);
    return false;
  }
  return true;
}

/**
 * Carries anything kept before signing in up to the account.
 *
 * Deliberately additive: it never deletes a remote row with no local
 * counterpart, because signing in on a fresh device would otherwise wipe the
 * account's list to match an empty browser. Conflicts keep the remote copy,
 * which is the one that has been synced across devices.
 */
export async function mergeLocalIntoAccount(local: SavedRecord[]): Promise<SavedRecord[]> {
  const remote = await listRemote();
  if (remote === undefined) return local;

  const known = new Set(remote.map((r) => savedRecordKey(r.kind, r.number)));
  const toUpload = local.filter((entry) => !known.has(savedRecordKey(entry.kind, entry.number)));
  for (const entry of toUpload) await saveRemote(entry);

  return toUpload.length > 0 ? ((await listRemote()) ?? remote) : remote;
}
