/**
 * Reading and writing site settings. Server-only: writing holds a service-role key.
 *
 * READS go through the PUBLISHABLE key, because `prop_site_settings` grants
 * select to `anon` — the footer needs the answer on every page and there is
 * nothing secret in "is the coverage note on".
 *
 * WRITES go through the SERVICE-ROLE key, which bypasses row level security.
 * That is why the table has no write policy at all: an anon key that could
 * write here could change what the site says about its own coverage, and this
 * product's whole claim is that its statements about coverage are true. The
 * same arrangement `prop_design_index` uses for ingestion.
 *
 * Every write is gated on an operator session BEFORE this module is reached —
 * see `admin.ts`. Nothing here checks a credential, so nothing here may be
 * called from a handler that has not.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig, supabaseServiceConfig } from "../live/credentials.server";
import {
  DEFAULT_SETTINGS,
  isSettingKey,
  readSettings,
  type SettingKey,
  type SiteSettings,
} from "./settings";

const TABLE = "prop_site_settings";

/**
 * The settings a visitor's page should honour.
 *
 * NEVER THROWS AND NEVER RETURNS NOTHING. A settings read that failed would
 * otherwise have to become an error state on every screen in the app, for a
 * question whose honest answer when unreachable is simply "the defaults" — and
 * the defaults are the quiet ones, so an outage cannot silently turn something
 * on.
 */
export async function loadSiteSettings(): Promise<SiteSettings> {
  const config = supabasePublicConfig();
  if (!config) return DEFAULT_SETTINGS;

  try {
    const client = createClient(config.url, config.publishableKey, {
      auth: { persistSession: false },
    });
    const { data, error } = await client.from(TABLE).select("key, value");
    if (error || !data) return DEFAULT_SETTINGS;
    return readSettings(data as { key: string; value: unknown }[]);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export type WriteOutcome = "ok" | "not-configured" | "failed";

/**
 * Sets one setting. The key must be one the app declares.
 *
 * `isSettingKey` is the guard that keeps this from being "write any row": the
 * handler above validates the session, and this validates the target. Without
 * it a caller who reached the handler could seed arbitrary rows into a table
 * every visitor reads.
 */
export async function writeSiteSetting(key: string, value: boolean): Promise<WriteOutcome> {
  if (!isSettingKey(key)) return "failed";

  const config = supabaseServiceConfig();
  if (!config) return "not-configured";

  try {
    const client = createClient(config.url, config.serviceRoleKey, {
      auth: { persistSession: false },
    });
    const { error } = await client
      .from(TABLE)
      .upsert({ key: key satisfies SettingKey, value, updated_at: new Date().toISOString() });
    return error ? "failed" : "ok";
  } catch {
    return "failed";
  }
}
