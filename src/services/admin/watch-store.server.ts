/**
 * Reading the watch store for the operator panel. Server-only: it holds a
 * service-role key.
 *
 * SERVICE-ROLE, LIKE THE ENGAGEMENT READ AND FOR THE SAME REASON. The aggregate
 * across every browser that has ever subscribed is not something a publishable
 * key may reach — and the three watch tables grant `anon` no select at all, so
 * `prop_watch_overview` is granted to `service_role` alone.
 *
 * Every read is gated on an operator session BEFORE this module is reached —
 * see `admin.ts`. Nothing here checks a credential, so nothing here may be
 * called from a handler that has not.
 */
import { createClient } from "@supabase/supabase-js";
import { supabaseServiceConfig } from "../live/credentials.server";
import { STORE_NOT_READ, type WatchStoreOverview } from "./watch-store";

interface OverviewWire {
  claimed?: unknown;
  origin?: unknown;
  endpoints?: unknown;
  watches?: unknown;
  unchecked?: unknown;
  changed?: unknown;
  scheduled?: unknown;
}

/** A count, or zero. Postgres sends `count(*)` as a number through `json_build_object`. */
const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

export async function loadWatchStore(): Promise<WatchStoreOverview> {
  const config = supabaseServiceConfig();
  if (!config) return { ...STORE_NOT_READ };

  try {
    const client = createClient(config.url, config.serviceRoleKey, {
      auth: { persistSession: false },
    });
    const { data, error } = await client.rpc("prop_watch_overview");
    if (error || !data || typeof data !== "object") {
      /*
        A MISSING FUNCTION IS THE ANSWER THIS PANEL EXISTS FOR, and it arrives
        here as an error like any other. It stays `reachable: false` rather than
        becoming a claim about the store, because prop cannot tell an absent
        function from an unreachable project from this side — the sentence on
        screen says exactly that, and re-running the migration settles both.
      */
      if (error) console.error("watch store read failed", error);
      return { ...STORE_NOT_READ };
    }

    const row = data as OverviewWire;
    return {
      reachable: true,
      claimed: row.claimed === true,
      origin: typeof row.origin === "string" && row.origin ? row.origin : undefined,
      endpoints: count(row.endpoints),
      watches: count(row.watches),
      unchecked: count(row.unchecked),
      changed: count(row.changed),
      // NULL is "could not tell", and it must not arrive as `false`.
      scheduled: typeof row.scheduled === "boolean" ? row.scheduled : undefined,
    };
  } catch (error) {
    console.error("watch store read failed", error);
    return { ...STORE_NOT_READ };
  }
}
