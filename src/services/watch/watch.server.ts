/**
 * The watch store and the sweep. Server-only.
 *
 * EVERY FUNCTION HERE GOES THROUGH THE PUBLISHABLE KEY, and what makes that
 * safe is what the RPCs return rather than which key calls them. Neither
 * `prop_watches` nor `prop_push_subscriptions` nor `prop_push_keys` grants
 * `anon` a select — verified against the live project — so the functions are
 * the only door, and each one is keyed by a capability:
 *
 *   * a BROWSER'S calls are keyed by its push endpoint, which carries an
 *     unguessable token issued by the push service. Holding it is what proves
 *     the caller owns those watches; it cannot be enumerated and is never
 *     listed.
 *   * the SWEEP'S calls are keyed by a token generated in Postgres, which
 *     pg_cron sends to this Worker and this Worker sends straight back. prop
 *     never holds it between requests, so there is no push credential in the
 *     deployment's configuration at all.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig } from "../live/credentials.server";
import { generateVapidKeys } from "./vapid";
import { problemFor, type StoreOutcome, type StoreProblem } from "../store-outcome";

function client() {
  const config = supabasePublicConfig();
  if (!config) return undefined;
  return createClient(config.url, config.publishableKey, { auth: { persistSession: false } });
}

/**
 * The application-server key a browser subscribes with, claiming one if this
 * deployment has none yet.
 *
 * FIRST CLAIM WINS AND EVERY LATER CALLER GETS THE SAME PAIR, which is what
 * keeps existing subscriptions valid: a subscription is bound to the key it was
 * made with, so a second pair would silently orphan everybody already watching.
 *
 * IT USED TO IGNORE THE ERROR AND THAT IS WHAT HID THE OUTAGE. The first call's
 * `error` was never read, so "nobody has claimed a key yet" and "there is no
 * such function" were the same answer — and prop responded to the second by
 * generating a P-256 keypair and making a SECOND call that could not work
 * either, then returning nothing. Every deployment whose migration had rolled
 * back therefore looked identical to one having a bad minute, on a screen that
 * offered to try again. The read is checked now, and a store that is not there
 * costs no keygen.
 */
export async function applicationServerKey(
  origin?: string | undefined,
): Promise<{ key: string } | { problem: StoreProblem }> {
  const supabase = client();
  // Nothing to ask. Not a bad minute, and not something a retry reaches.
  if (!supabase) return { problem: "no-store" };

  try {
    // Asked for first, so the ordinary case costs one round trip and no key
    // generation at all.
    const existing = await supabase.rpc("prop_push_claim_keys", {
      p_public: null,
      p_private: null,
      p_origin: origin ?? null,
    });
    if (existing.error) {
      console.error("push key read failed", existing.error);
      return { problem: problemFor(existing.error) };
    }
    if (typeof existing.data === "string" && existing.data) return { key: existing.data };

    const keys = await generateVapidKeys();
    const claimed = await supabase.rpc("prop_push_claim_keys", {
      p_public: keys.publicKey,
      p_private: keys.privateJwk,
      p_origin: origin ?? null,
    });
    if (claimed.error) {
      console.error("push key claim failed", claimed.error);
      return { problem: problemFor(claimed.error) };
    }
    return typeof claimed.data === "string" && claimed.data
      ? { key: claimed.data }
      : { problem: "unreachable" };
  } catch (error) {
    console.error("application server key failed", error);
    return { problem: "unreachable" };
  }
}

export interface WatchRow {
  kind: "mark" | "patent";
  number: string;
  label?: string | undefined;
  createdAt: string;
  lastCheckedAt?: string | undefined;
  lastChangedAt?: string | undefined;
  changeNote?: string | undefined;
}

export async function addWatch(input: {
  endpoint: string;
  kind: "mark" | "patent";
  number: string;
  label?: string | undefined;
  fingerprint?: string | undefined;
}): Promise<StoreOutcome> {
  const supabase = client();
  if (!supabase) return "no-store";
  try {
    const { data, error } = await supabase.rpc("prop_watch_add", {
      p_endpoint: input.endpoint,
      p_kind: input.kind,
      p_number: input.number,
      p_label: input.label ?? null,
      p_fingerprint: input.fingerprint ?? null,
    });
    if (error) {
      console.error("watch add failed", error);
      return problemFor(error);
    }
    /*
      A NULL ROW IS THE FUNCTION REFUSING ITS ARGUMENTS, not a failed request.
      `prop_watch_add` returns null for a number, kind or endpoint that does not
      match its own shape, and that is prop handing the register something it
      would not accept — a bug here rather than a gap out there.
    */
    return typeof data === "string" ? "ok" : "unreachable";
  } catch (error) {
    console.error("watch add failed", error);
    return "unreachable";
  }
}

export async function removeWatch(
  endpoint: string,
  kind: "mark" | "patent",
  number: string,
): Promise<boolean> {
  const supabase = client();
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.rpc("prop_watch_remove", {
      p_endpoint: endpoint,
      p_kind: kind,
      p_number: number,
    });
    return !error && data === true;
  } catch (error) {
    console.error("watch remove failed", error);
    return false;
  }
}

interface WatchWire {
  kind?: string;
  number?: string;
  label?: string | null;
  created_at?: string;
  last_checked_at?: string | null;
  last_changed_at?: string | null;
  change_note?: string | null;
}

const toRow = (row: WatchWire): WatchRow => ({
  kind: row.kind === "patent" ? "patent" : "mark",
  number: row.number ?? "",
  label: row.label ?? undefined,
  createdAt: row.created_at ?? "",
  lastCheckedAt: row.last_checked_at ?? undefined,
  lastChangedAt: row.last_changed_at ?? undefined,
  changeNote: row.change_note ?? undefined,
});

export async function listWatches(endpoint: string): Promise<WatchRow[] | undefined> {
  const supabase = client();
  if (!supabase) return undefined;
  try {
    const { data, error } = await supabase.rpc("prop_watches_for", { p_endpoint: endpoint });
    if (error) return undefined;
    return (Array.isArray(data) ? (data as WatchWire[]) : []).map(toRow);
  } catch (error) {
    console.error("watch list failed", error);
    return undefined;
  }
}

/** The changes a browser has not been shown, marked as shown by the read. */
export async function pendingChanges(endpoint: string): Promise<WatchRow[]> {
  const supabase = client();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc("prop_watch_pending", { p_endpoint: endpoint });
    if (error) return [];
    return (Array.isArray(data) ? (data as WatchWire[]) : []).map(toRow);
  } catch (error) {
    console.error("watch pending failed", error);
    return [];
  }
}

/* ---------- the sweep ---------- */

export interface SweepContext {
  vapidPublic: string;
  vapidPrivate: JsonWebKey;
  origin?: string | undefined;
}

export interface DueWatch {
  id: string;
  endpoint: string;
  kind: "mark" | "patent";
  number: string;
  label?: string | undefined;
  fingerprint?: string | undefined;
}

export async function sweepContext(token: string): Promise<SweepContext | undefined> {
  const supabase = client();
  if (!supabase) return undefined;
  try {
    const { data, error } = await supabase.rpc("prop_sweep_context", { p_token: token });
    if (error) return undefined;
    const row = (Array.isArray(data) ? data[0] : data) as
      { vapid_public?: string; vapid_private?: JsonWebKey; origin?: string | null } | undefined;
    if (!row?.vapid_public || !row.vapid_private) return undefined;
    return {
      vapidPublic: row.vapid_public,
      vapidPrivate: row.vapid_private,
      origin: row.origin ?? undefined,
    };
  } catch {
    return undefined;
  }
}

export async function dueWatches(token: string, limit: number): Promise<DueWatch[]> {
  const supabase = client();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc("prop_watches_due", {
      p_token: token,
      p_limit: limit,
    });
    if (error) return [];
    return (
      Array.isArray(data)
        ? (data as Array<{
            id?: string;
            endpoint?: string;
            kind?: string;
            number?: string;
            label?: string | null;
            fingerprint?: string | null;
          }>)
        : []
    ).map((row) => ({
      id: row.id ?? "",
      endpoint: row.endpoint ?? "",
      kind: row.kind === "patent" ? ("patent" as const) : ("mark" as const),
      number: row.number ?? "",
      label: row.label ?? undefined,
      fingerprint: row.fingerprint ?? undefined,
    }));
  } catch {
    return [];
  }
}

/**
 * Records what one check saw.
 *
 * `fingerprint` UNDEFINED MEANS THE REGISTER DID NOT ANSWER, and Postgres
 * treats that as "no change" rather than as a change to nothing — § Live
 * sources rule 6, in the one place where getting it wrong sends somebody a
 * notification saying their mark moved because a request timed out.
 */
export async function recordCheck(
  token: string,
  id: string,
  fingerprint: string | undefined,
  note: string | undefined,
  label: string | undefined,
): Promise<void> {
  const supabase = client();
  if (!supabase) return;
  try {
    await supabase.rpc("prop_watch_checked", {
      p_token: token,
      p_id: id,
      p_fingerprint: fingerprint ?? null,
      p_note: note ?? null,
      p_label: label ?? null,
    });
  } catch (error) {
    console.error("watch check record failed", error);
  }
}

export async function endpointsToWake(token: string): Promise<string[]> {
  const supabase = client();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc("prop_endpoints_to_wake", { p_token: token });
    if (error) return [];
    return (Array.isArray(data) ? (data as Array<{ endpoint?: string }>) : [])
      .map((row) => row.endpoint ?? "")
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function recordPushResult(
  token: string,
  endpoint: string,
  ok: boolean,
  gone: boolean,
): Promise<void> {
  const supabase = client();
  if (!supabase) return;
  try {
    await supabase.rpc("prop_push_result", {
      p_token: token,
      p_endpoint: endpoint,
      p_ok: ok,
      p_gone: gone,
    });
  } catch {
    /* A bookkeeping failure must never fail the sweep. */
  }
}
