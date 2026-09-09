/**
 * Reading and writing search events. Server-only: reading holds a service-role key.
 *
 * The two halves use DIFFERENT credentials, and the asymmetry is the design.
 *
 * WRITING goes through the PUBLISHABLE key and `prop_record_event`, a
 * `security definer` function granted to `anon`. That function validates what
 * it is handed, so it is the single door and the table itself grants nobody
 * anything. It also means recording works on a deployment with no service-role
 * key — the same deployment whose settings are read-only. Usage is still
 * captured; only the panel that reads it goes dark.
 *
 * READING goes through the SERVICE-ROLE key, because the aggregate of
 * everything everyone searched is not something a publishable key may reach.
 * `prop_events_overview` is granted to `service_role` alone.
 *
 * Every read is gated on an operator session BEFORE this module is reached —
 * see `admin.ts`. Nothing here checks a credential, so nothing here may be
 * called from a handler that has not.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig, supabaseServiceConfig } from "../live/credentials.server";
import {
  NOT_RECORDED,
  isEventKind,
  type EventKind,
  type LogoAllowanceHealth,
  type OperatorEngagement,
} from "./events";

/**
 * Records one search. NEVER THROWS, and never makes anybody wait.
 *
 * A visitor is mid-search when this runs. An events table is a thing prop keeps
 * for its own benefit, and no failure of it may become a failure of the thing
 * the visitor actually asked for — so every path here returns quietly.
 */
export async function recordEvent(kind: string, term: string | undefined): Promise<void> {
  const config = supabasePublicConfig();
  if (!config) return;

  try {
    const client = createClient(config.url, config.publishableKey, {
      auth: { persistSession: false },
    });
    await client.rpc("prop_record_event", {
      p_kind: kind,
      p_term: term ?? null,
    });
  } catch {
    /* Recording usage is never worth surfacing to someone running a search. */
  }
}

/** The count of logo searches in a window — the one usage prop already recorded. */
type ServiceClient = ReturnType<typeof serviceClient>;

const serviceClient = (url: string, key: string) =>
  createClient(url, key, { auth: { persistSession: false } });

async function logoSearches(client: ServiceClient, hours: number): Promise<number | undefined> {
  try {
    const since = new Date(Date.now() - hours * 3600_000).toISOString();
    const { count, error } = await client
      .from("prop_logo_searches")
      .select("id", { count: "exact", head: true })
      .gte("searched_at", since);
    if (error) return undefined;
    return count ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether a visitor can claim a logo search at all.
 *
 * READS THE CATALOGUE AND SPENDS NOTHING. The claim itself is a write, so a
 * diagnostic may not make one — it would consume the allowance it is inspecting
 * and record a search nobody ran. `prop_logo_allowance_health` answers from
 * `to_regprocedure` and a privilege check instead.
 *
 * UNDEFINED IS "COULD NOT ASK", never "cannot claim": the function is itself
 * one of the things a half-applied migration leaves out, so its absence must
 * not read as a finding about the deployment.
 */
async function logoAllowance(client: ServiceClient): Promise<LogoAllowanceHealth | undefined> {
  try {
    const { data, error } = await client.rpc("prop_logo_allowance_health");
    if (error || !data || typeof data !== "object") return undefined;
    const row = data as Record<string, unknown>;
    return {
      claimFunction: row["claimFunction"] === true,
      anonMayClaim: row["anonMayClaim"] === true,
      table: row["table"] === true,
      anonymousShape: row["anonymousShape"] === true,
    };
  } catch {
    return undefined;
  }
}

/**
 * Everything the engagement half of the panel prints, in one round trip.
 *
 * A FAILURE RETURNS `NOT_RECORDED`, not an empty overview. The distinction is
 * the whole contract: `recorded: false` makes the screen print a dash and say
 * the store could not be read, where `total: 0` would tell an operator nobody
 * used the product today.
 */
export async function loadEngagement(hours: number): Promise<OperatorEngagement> {
  const config = supabaseServiceConfig();
  if (!config) return { ...NOT_RECORDED };

  try {
    const client = serviceClient(config.url, config.serviceRoleKey);

    const [overview, logos, allowance] = await Promise.all([
      client.rpc("prop_events_overview", { p_hours: hours }),
      logoSearches(client, hours),
      logoAllowance(client),
    ]);

    if (overview.error || !overview.data) {
      return { ...NOT_RECORDED, logoSearches: logos, logoAllowance: allowance };
    }

    const raw = overview.data as {
      total?: number;
      series?: { at: string; n: number }[];
      kinds?: { kind: string; n: number }[];
      terms?: { term: string; n: number }[];
    };

    return {
      recorded: true,
      total: raw.total ?? 0,
      series: raw.series ?? [],
      // An unknown kind is dropped rather than rendered: the writer already
      // folds anything unrecognised into `other`, so a row that still fails
      // this test came from outside the app and is not a category to chart.
      kinds: (raw.kinds ?? []).filter((k): k is { kind: EventKind; n: number } =>
        isEventKind(k.kind),
      ),
      terms: raw.terms ?? [],
      logoSearches: logos,
      logoAllowance: allowance,
    };
  } catch {
    return { ...NOT_RECORDED };
  }
}
