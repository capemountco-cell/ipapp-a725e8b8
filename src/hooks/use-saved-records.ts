/**
 * Saved records, from wherever they actually live.
 *
 * The mirror of `use-saved-profiles.ts` for the other thing a reader can keep,
 * and deliberately the same shape: signed in they come from the account and
 * follow you between devices, signed out they come from this browser, and
 * callers get one list and one pair of mutators without branching on which.
 *
 * Signing in merges: anything kept locally beforehand is carried up rather than
 * stranded. The merge is additive and never deletes a remote row, because a
 * fresh device with an empty browser must not wipe the account's list to match.
 */
import { useCallback, useEffect, useState } from "react";
import type { SavedRecord } from "@/domain/types";
import { savedRecordKey } from "@/domain/types";
import {
  listRemote,
  mergeLocalIntoAccount,
  removeRemote,
  saveRemote,
} from "@/services/account/saved-records";
import {
  listSavedRecords as listLocal,
  saveRecord as saveLocal,
  unsaveRecord as unsaveLocal,
  subscribe,
} from "@/services/store";
import { useAccount } from "./use-account";

export interface SavedRecordsState {
  records: SavedRecord[];
  /** True while the first account read is in flight. */
  loading: boolean;
  /** Where these rows came from, so a screen can say so honestly. */
  source: "account" | "device";
  save: (record: SavedRecord) => Promise<void>;
  unsave: (kind: SavedRecord["kind"], number: string) => Promise<void>;
  isSaved: (kind: SavedRecord["kind"], number: string) => boolean;
}

export function useSavedRecords(): SavedRecordsState {
  const { account, loading: accountLoading } = useAccount();
  const [records, setRecords] = useState<SavedRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const signedIn = !!account;

  const refresh = useCallback(async () => {
    if (!signedIn) {
      setRecords(listLocal());
      setLoading(false);
      return;
    }
    const rows = await listRemote();
    setRecords(rows ?? listLocal());
    setLoading(false);
  }, [signedIn]);

  // First load, and again whenever the account changes. Signing in merges the
  // local list up; signing out falls straight back to it.
  useEffect(() => {
    if (accountLoading) return;
    let active = true;

    void (async () => {
      if (signedIn) {
        const merged = await mergeLocalIntoAccount(listLocal());
        if (active) {
          setRecords(merged);
          setLoading(false);
        }
        return;
      }
      if (active) {
        setRecords(listLocal());
        setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [signedIn, accountLoading]);

  // Local writes from elsewhere in the app still need to land, so the store
  // subscription stays live even when signed in — it is how a save made on a
  // record sheet reaches this list.
  useEffect(() => subscribe(() => void refresh()), [refresh]);

  const save = useCallback(
    async (record: SavedRecord) => {
      // Always write locally: it keeps the list correct while offline and means
      // signing out never loses what was just kept.
      saveLocal(record);
      if (signedIn) await saveRemote({ ...record, number: record.number.trim().toUpperCase() });
      await refresh();
    },
    [signedIn, refresh],
  );

  const unsave = useCallback(
    async (kind: SavedRecord["kind"], number: string) => {
      unsaveLocal(kind, number);
      if (signedIn) await removeRemote(kind, number.trim().toUpperCase());
      await refresh();
    },
    [signedIn, refresh],
  );

  return {
    records,
    loading: loading || accountLoading,
    source: signedIn ? "account" : "device",
    save,
    unsave,
    isSaved: (kind, number) =>
      records.some((r) => savedRecordKey(r.kind, r.number) === savedRecordKey(kind, number)),
  };
}
