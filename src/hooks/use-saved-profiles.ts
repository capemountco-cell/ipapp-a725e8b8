/**
 * Saved profiles, from wherever they actually live.
 *
 * Signed in, they come from the account and follow you between devices. Signed
 * out — or with no account service attached at all — they come from this
 * browser, exactly as before. Callers get one list and one pair of mutators and
 * never branch on which.
 *
 * Signing in merges: anything pinned locally beforehand is carried up to the
 * account rather than stranded. The merge is additive and never deletes a
 * remote row, because a fresh device with an empty browser must not wipe the
 * account's list to match it.
 */
import { useCallback, useEffect, useState } from "react";
import type { SavedProfile } from "@/domain/types";
import {
  listRemote,
  mergeLocalIntoAccount,
  removeRemote,
  saveRemote,
} from "@/services/account/saved-profiles";
import {
  listSaved as listLocal,
  saveProfile as saveLocal,
  unsaveProfile as unsaveLocal,
  subscribe,
} from "@/services/store";
import { useAccount } from "./use-account";

export interface SavedProfilesState {
  saved: SavedProfile[];
  /** True while the first account read is in flight. */
  loading: boolean;
  /** Where these rows came from, so the UI can say so honestly. */
  source: "account" | "device";
  save: (profile: SavedProfile) => Promise<void>;
  unsave: (entityId: string) => Promise<void>;
  isSaved: (entityId: string) => boolean;
}

export function useSavedProfiles(): SavedProfilesState {
  const { account, loading: accountLoading } = useAccount();
  const [saved, setSaved] = useState<SavedProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const signedIn = !!account;

  const refresh = useCallback(async () => {
    if (!signedIn) {
      setSaved(listLocal());
      setLoading(false);
      return;
    }
    const rows = await listRemote();
    setSaved(rows ?? listLocal());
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
          setSaved(merged);
          setLoading(false);
        }
        return;
      }
      if (active) {
        setSaved(listLocal());
        setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [signedIn, accountLoading]);

  // Local writes from elsewhere in the app still need to land, so keep the
  // store subscription live even when signed in — it is how a save made on
  // another route reaches this list.
  useEffect(() => subscribe(() => void refresh()), [refresh]);

  const save = useCallback(
    async (profile: SavedProfile) => {
      // Always write locally: it keeps the list correct while offline and means
      // signing out never loses what was just pinned.
      saveLocal(profile);
      if (signedIn) await saveRemote(profile);
      await refresh();
    },
    [signedIn, refresh],
  );

  const unsave = useCallback(
    async (entityId: string) => {
      unsaveLocal(entityId);
      if (signedIn) await removeRemote(entityId);
      await refresh();
    },
    [signedIn, refresh],
  );

  return {
    saved,
    loading: loading || accountLoading,
    source: signedIn ? "account" : "device",
    save,
    unsave,
    isSaved: (entityId) => saved.some((entry) => entry.entityId === entityId),
  };
}
