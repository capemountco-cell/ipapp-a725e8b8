/**
 * A MIGRATION IS ONE TRANSACTION, SO ITS LAST STATEMENT CAN DELETE ITS FIRST.
 *
 * `0016_prop_watches.sql` ended with a bare `select cron.schedule(...)` and
 * named `net.http_post` inside `prop_sweep_tick`, and it created NEITHER
 * extension — while `0011_prop_marks.sql` two files over creates `pg_trgm` the
 * moment it needs it. On a project without pg_cron enabled, `cron.job` does not
 * resolve, the statement raises `3F000`, and the tables, functions and grants
 * above it all roll back with it. Nothing is left behind and nothing says so.
 *
 * WHAT THAT LOOKED LIKE FROM A PHONE was the whole feature refusing. The
 * browser asks for an application-server key, `prop_push_claim_keys` does not
 * exist, and the bell answers "Could not set that up just now — try again in a
 * moment." on every record, on every device, for ever. A sweep that cannot be
 * scheduled is a feature that is LATE; a store that was never created is a
 * feature that is ABSENT, and the second was standing in for the first.
 *
 * So the rule is structural rather than a reading of this one file: anything
 * reaching for an extension's schema lives inside a block that CATCHES, so the
 * worst it can cost is the half that needs the extension. A later edit that
 * puts a bare `cron.` statement back fails here rather than on a deployment
 * three months later.
 *
 * Measured against the file as it shipped, both halves of the first test fail.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migration = readFileSync(
  path.join(root, "supabase/migrations/0016_prop_watches.sql"),
  "utf8",
);

/** The file with `-- line` and block comments removed, so prose cannot satisfy a rule. */
const sql = migration.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*--.*$/gm, " ");

/**
 * The `$$ … $$` blocks that RUN while the migration is applying.
 *
 * A `do` block executes on the spot, so an unresolved schema inside one aborts
 * the transaction. A plpgsql FUNCTION body does not: it is planned when the
 * function is first called, which is why `prop_sweep_tick` can name
 * `net.http_post` on a project with no `net` schema and still be created. That
 * distinction is the whole difference between a sweep that cannot post and a
 * store that was never built, so the rule is drawn where it actually bites.
 */
const blocks = [...sql.matchAll(/(\w+)?\s*\$\$([\s\S]*?)\$\$/g)];
const doBlocks = blocks.filter((m) => m[1]?.toLowerCase() === "do").map((m) => m[2] ?? "");
const outsideBlocks = sql.replace(/\$\$[\s\S]*?\$\$/g, " ");

/** Anything that only resolves once an extension is installed. */
const EXTENSION_SCHEMA = /\b(?:cron|net)\.[a-z_]+/i;

describe("the watch migration cannot take its own store down", () => {
  it("names cron and net only where a handler can catch", () => {
    /*
      NOTHING AT THE TOP LEVEL, which is exactly what shipped: a bare
      `select cron.schedule(...)` has nowhere to put a handler, so a project
      without pg_cron loses the tables it had just created.
    */
    expect(outsideBlocks).not.toMatch(EXTENSION_SCHEMA);

    expect(doBlocks.length).toBeGreaterThan(0);
    for (const body of doBlocks) {
      if (!EXTENSION_SCHEMA.test(body)) continue;
      expect(body.toLowerCase()).toContain("exception when others");
    }
  });

  it("declares the extensions it depends on", () => {
    // 0011 sets the precedent: a migration creates the extension it needs
    // rather than assuming a project already enabled it.
    expect(sql).toMatch(/create extension if not exists pg_cron/i);
    expect(sql).toMatch(/create extension if not exists pg_net/i);
  });

  it("builds the store before it tries to schedule anything", () => {
    const store = sql.indexOf("create table if not exists public.prop_watches");
    const schedule = sql.search(/cron\.schedule/i);
    expect(store).toBeGreaterThan(-1);
    expect(schedule).toBeGreaterThan(store);
  });
});

describe("the operator can see the store", () => {
  /*
    THE BELL FAILED EVERYWHERE AND NOTHING COULD SAY WHY. A browser is told a
    watch did not happen and deliberately not told about prop's plumbing;
    `check-deployment.ts` may not ask, because claiming the keypair is a WRITE;
    and the three tables grant `anon` no select. `/aaravos` is the one surface
    exempt from § What a reader is never told, so it is the only place this can
    be answered — and it needs a function to answer with.
  */
  it("exposes prop_watch_overview to the service role and to nobody else", () => {
    expect(sql).toMatch(/create or replace function public\.prop_watch_overview\(\)/i);
    expect(sql).toMatch(
      /grant execute on function public\.prop_watch_overview\(\) to service_role/i,
    );

    /*
      REVOKED BY NAME, because a `revoke from public` does NOT remove the direct
      grant Supabase makes to `anon` and `authenticated` through
      `alter default privileges` — the leak § What people did records shipping
      for about a minute on `prop_events_overview`.
    */
    expect(sql).toMatch(
      /revoke execute on function public\.prop_watch_overview\(\) from anon, authenticated/i,
    );
  });

  it("reports an unreadable schedule as unknown rather than as absent", () => {
    // `v_scheduled := null` inside the handler is the whole point: pg_cron may
    // not be installed, and printing that as "not scheduled" would be § Live
    // sources rule 6 on the figure an operator would act on.
    const overview = sql.slice(sql.indexOf("prop_watch_overview"));
    expect(overview).toMatch(/v_scheduled\s*:=\s*null/i);
  });
});

/**
 * The logo allowance's own operator door.
 *
 * Same shape and same reason as `prop_watch_overview` one migration over: the
 * logo search refused every upload with "the allowance could not be checked",
 * and the panel's own count could not contradict it — that figure is read off
 * the table with the service key, while the claim goes through a function with
 * the publishable one. A deployment missing the function therefore printed a
 * healthy number above a feature that refused everybody.
 */
describe("the operator can see the logo claim path", () => {
  const allowance = readFileSync(
    path.join(root, "supabase/migrations/0017_prop_logo_allowance_health.sql"),
    "utf8",
  )
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*--.*$/gm, " ");

  it("exposes prop_logo_allowance_health to the service role and to nobody else", () => {
    expect(allowance).toMatch(/create or replace function public\.prop_logo_allowance_health\(\)/i);
    expect(allowance).toMatch(
      /grant execute on function public\.prop_logo_allowance_health\(\) to service_role/i,
    );
    // Revoked BY NAME: Supabase's own default grant to anon survives a
    // `revoke from public` — the leak § What people did records.
    expect(allowance).toMatch(
      /revoke execute on function public\.prop_logo_allowance_health\(\) from anon, authenticated/i,
    );
  });

  it("reads the catalogue rather than claiming anything", () => {
    /*
      A DIAGNOSTIC MAY NOT SPEND WHAT IT DIAGNOSES. Claiming is a write: it
      consumes the allowance and records a search nobody ran, which is why
      `check-deployment.ts` may not call it either. `to_regprocedure` answers
      null for a name nothing holds instead of throwing, which is what lets the
      check survive the very absence it exists to report.
    */
    expect(allowance).toMatch(/to_regprocedure/i);
    expect(allowance).not.toMatch(/\binsert\b|\bupdate\b|\bdelete\b/i);

    /*
      AND IT MAY NOT QUERY THE TABLE IT REPORTS ON, which shipped wrong once. A
      statement naming `prop_logo_searches` is planned when the RETURN runs, so
      a single `count(*)` threw the whole function on a project with no counter
      table — and the panel then printed "could not be read" about precisely the
      state the function exists to name. The catalogue answers null for an
      absent object; a query against one raises `42P01`.
    */
    expect(allowance).not.toMatch(/from\s+public\.prop_logo_searches/i);
    expect(allowance).not.toMatch(/prop_claim_logo_search\s*\(\s*[^)]*\)\s*;/i);
  });
});
