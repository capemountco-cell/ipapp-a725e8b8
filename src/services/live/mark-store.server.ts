/**
 * Bird's copy of retrieved trademark records, `prop_mark_records`. See the
 * migration for why it exists: a mark page resolves through a metered index,
 * and the host keeps no rendered page at the edge.
 *
 * Reads take the publishable key; writes take the service-role key and nothing
 * else. With no service key nothing is ever stored and every page asks the
 * index, exactly as before this existed. Every function here swallows its own
 * failure — a copy Bird keeps for its own benefit must never fail a page.
 */
import { createClient } from "@supabase/supabase-js";
import type { SourceRecord } from "@/domain/types";
import { supabasePublicConfig, supabaseServiceConfig } from "./credentials.server";

/** A copy younger than this is served without asking the index. */
export const FRESH_MS = 7 * 24 * 60 * 60 * 1000;

export interface StoredMark {
  record: SourceRecord;
  retrievedAt: string;
}

/** `undefined` — nothing held, or the copy could not be read. */
export async function readStoredMark(serial: string): Promise<StoredMark | undefined> {
  const config = supabasePublicConfig();
  if (!config || !/^\d{7,8}$/.test(serial)) return undefined;
  try {
    const db = createClient(config.url, config.publishableKey, {
      auth: { persistSession: false },
    });
    const { data, error } = await db
      .from("prop_mark_records")
      .select("record, retrieved_at")
      .eq("serial", serial)
      .maybeSingle();
    if (error || !data) return undefined;
    const row = data as { record: SourceRecord; retrieved_at: string };
    return { record: row.record, retrievedAt: row.retrieved_at };
  } catch {
    return undefined;
  }
}

export async function storeMark(serial: string, stored: StoredMark): Promise<void> {
  const config = supabaseServiceConfig();
  if (!config || !/^\d{7,8}$/.test(serial)) return;
  try {
    const db = createClient(config.url, config.serviceRoleKey, {
      auth: { persistSession: false },
    });
    await db
      .from("prop_mark_records")
      .upsert({ serial, record: stored.record, retrieved_at: stored.retrievedAt });
  } catch {
    // Never a failure of the page.
  }
}

export const isFresh = (stored: StoredMark, now: number): boolean =>
  now - Date.parse(stored.retrievedAt) < FRESH_MS;
