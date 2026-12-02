/**
 * Bird's copy of federal IP dockets, `prop_court_cases`. See the migration for
 * why it exists: CourtListener's free allowance is 125 requests a day, and a
 * case page read live costs three.
 *
 * Reads take the publishable key (the rows are public register facts); writes
 * take the service-role key and nothing else. With no service key the copy is
 * never filled, and every caller reports the source as not reached rather than
 * as holding no cases.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig, supabaseServiceConfig } from "./credentials.server";
import { type CourtCase, type CourtCaseRow, fromRow, toRow } from "./court-cases";

const reader = () => {
  const config = supabasePublicConfig();
  return config
    ? createClient(config.url, config.publishableKey, { auth: { persistSession: false } })
    : undefined;
};

const writer = () => {
  const config = supabaseServiceConfig();
  return config
    ? createClient(config.url, config.serviceRoleKey, { auth: { persistSession: false } })
    : undefined;
};

export const canStore = (): boolean => !!supabaseServiceConfig();

/** `undefined` — the copy could not be read. `null` — it holds no such case. */
export async function readStoredCase(
  docketId: string,
): Promise<(CourtCase & { partiesRetrieved: boolean }) | null | undefined> {
  const db = reader();
  if (!db) return undefined;
  const { data, error } = await db
    .from("prop_court_cases")
    .select("*")
    .eq("docket_id", Number(docketId))
    .maybeSingle();
  if (error) return undefined;
  return data ? fromRow(data as CourtCaseRow) : null;
}

/** Newest first. `undefined` when the copy could not be read. */
export async function readRecentStored(
  since: string,
  limit: number,
): Promise<CourtCase[] | undefined> {
  const db = reader();
  if (!db) return undefined;
  const { data, error } = await db
    .from("prop_court_cases")
    .select("*")
    .gte("date_filed", since)
    .order("date_filed", { ascending: false })
    .order("docket_id", { ascending: false })
    .limit(limit);
  if (error) return undefined;
  return (data as CourtCaseRow[]).map(fromRow);
}

/** Every stored case, for the sitemap. Keyset walk, capped at one file's worth. */
export async function readSitemapCases(): Promise<
  Array<Pick<CourtCase, "courtId" | "docketId" | "caseName" | "modified" | "filed">> | undefined
> {
  const db = reader();
  if (!db) return undefined;
  const out: Array<Pick<CourtCase, "courtId" | "docketId" | "caseName" | "modified" | "filed">> =
    [];
  let after = 0;
  for (let i = 0; i < 10 && out.length < 10_000; i += 1) {
    const { data, error } = await db
      .from("prop_court_cases")
      .select("docket_id, court_id, case_name, source_modified, date_filed")
      .gt("docket_id", after)
      .order("docket_id", { ascending: true })
      .limit(1000);
    if (error) return undefined;
    const rows = (data ?? []) as Array<
      Pick<CourtCaseRow, "docket_id" | "court_id" | "case_name" | "source_modified" | "date_filed">
    >;
    if (!rows.length) break;
    for (const r of rows) {
      out.push({
        docketId: String(r.docket_id),
        courtId: r.court_id,
        caseName: r.case_name,
        modified: r.source_modified ?? undefined,
        filed: r.date_filed ?? undefined,
      });
    }
    after = rows[rows.length - 1]!.docket_id;
  }
  return out;
}

/**
 * Stores search hits WITHOUT touching parties a case page already retrieved —
 * the docket facts are refreshed, the party list is left alone.
 */
export async function storeSearchHits(cases: CourtCase[]): Promise<boolean> {
  const db = writer();
  if (!db || !cases.length) return false;
  const rows = cases.map((c) => {
    const { parties: _p, parties_retrieved_at: _r, ...facts } = toRow(c, false);
    return { ...facts, retrieved_at: new Date().toISOString() };
  });
  const { error } = await db.from("prop_court_cases").upsert(rows, { onConflict: "docket_id" });
  return !error;
}

/** Stores a fully read case, parties included. */
export async function storeFullCase(c: CourtCase): Promise<boolean> {
  const db = writer();
  if (!db) return false;
  const { error } = await db
    .from("prop_court_cases")
    .upsert(
      { ...toRow(c, true), retrieved_at: new Date().toISOString() },
      { onConflict: "docket_id" },
    );
  return !error;
}

/**
 * Claims the refresh. A conditional update, so two requests arriving together
 * refresh once: only the one whose update matched a stale timestamp proceeds.
 */
export async function claimRefresh(everyHours: number): Promise<boolean> {
  const db = writer();
  if (!db) return false;
  const cutoff = new Date(Date.now() - everyHours * 3_600_000).toISOString();
  const { data, error } = await db
    .from("prop_court_sync")
    .update({ last_run_at: new Date().toISOString() })
    .eq("id", 1)
    .lt("last_run_at", cutoff)
    .select("id");
  return !error && Array.isArray(data) && data.length === 1;
}
