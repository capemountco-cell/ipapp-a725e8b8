/**
 * The Supabase browser client.
 *
 * Both values here are public by design and belong in the client bundle: the
 * project URL is an address, and the publishable key identifies the project
 * while granting nothing on its own — every table it can reach is gated by row
 * level security. That is why they may carry the `VITE_` prefix when nothing
 * else in this codebase may. The service-role key is a different object
 * entirely and must never appear in this file, this directory, or any module
 * reachable from the client.
 *
 * prop shares its Supabase project with another application by explicit choice.
 * Everything prop owns is prefixed `prop_` so it can never collide with the
 * host application's tables, and RLS scopes every row to its owner.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/*
 * DOT ACCESS, NOT BRACKETS, and the difference is the whole feature working.
 *
 * Vite inlines `import.meta.env.VITE_FOO` by static text substitution at build
 * time and rewrites dot access ONLY. Written as `import.meta.env["VITE_FOO"]`
 * these were left untouched, so the built bundle looked them up on the real
 * `import.meta.env` — which in production holds only MODE / BASE_URL / DEV /
 * PROD / SSR. Both came back undefined, `isAccountsConfigured` went false, and
 * every Supabase-backed feature switched itself off while reporting something
 * else: the logo search said "the allowance could not be checked".
 *
 * It worked in `vite dev` throughout, because there the object is real. See
 * `src/vite-env.d.ts` for why the brackets were there and what makes the dots
 * typecheck now.
 */
const url = import.meta.env.VITE_SUPABASE_URL ?? "";

/**
 * The key, under either name Supabase has used for it.
 *
 * Supabase renamed the anon key to the publishable key, and hosts still inject
 * one name or the other — Lovable's own integration has used
 * `VITE_SUPABASE_ANON_KEY`. They are the same public value, so reading only one
 * spelling means a correctly-configured project reports itself unconfigured and
 * nobody can tell why: the app does not fail, it quietly switches its
 * Supabase-backed features off. That is the same rule the vision vendors follow
 * in `credentials.server.ts` — a key set under a name prop does not read looks
 * exactly like no key at all.
 *
 * Both are listed statically, because Vite substitutes each reference by text
 * and cannot see a name assembled at runtime.
 */
const publishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";

/**
 * Accounts are optional. With no project configured prop still runs — search,
 * research and profiles are unaffected, and saved profiles fall back to this
 * browser. So this returns `undefined` rather than throwing, and every caller
 * treats a missing client as "not signed in" instead of an error state.
 */
export const isAccountsConfigured = (): boolean => url.length > 0 && publishableKey.length > 0;

let cached: SupabaseClient | undefined;

/**
 * The config the SERVER supplied, once asked for. See `ensureClient`.
 *
 * `null` means asked and answered "nothing configured" — distinct from
 * `undefined`, which means not asked yet. Without that distinction an
 * unconfigured deployment would re-ask on every single call.
 */
let runtimeConfig: { url: string; publishableKey: string } | null | undefined;

const build = (address: string, key: string): SupabaseClient => {
  cached ??= createClient(address, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // No email, no magic links, no OAuth: nothing ever arrives back through
      // a URL, so scanning every navigation for auth fragments is pure cost.
      detectSessionInUrl: false,
    },
  });
  return cached;
};

/**
 * The client, asking the server for configuration when the build had none.
 *
 * WHY THIS EXISTS. `VITE_` values are substituted into the bundle at BUILD
 * time. A host that supplies configuration as runtime secrets — which is how
 * this deployment supplies every other credential — cannot populate them, so
 * the build substitutes empty strings and the app silently concludes it has no
 * database. That shipped: every Supabase-backed feature switched itself off,
 * and the logo search reported it as an allowance it could not check.
 *
 * The build-time values still win when present, because they cost nothing and
 * are correct for an ordinary Vite deployment. The server is asked only when
 * they are absent, once per session, and a "nothing configured" answer is
 * remembered so an unconfigured deployment does not ask again.
 *
 * Async because a network call cannot be anything else. Every caller that
 * actually needs the database — the logo allowance and the design index — is
 * already async; `getClient` stays synchronous for the dormant account layer.
 */
export async function ensureClient(): Promise<SupabaseClient | undefined> {
  if (typeof window === "undefined") return undefined;
  if (cached) return cached;
  if (isAccountsConfigured()) return build(url, publishableKey);

  if (runtimeConfig === undefined) {
    try {
      const { getSupabasePublicConfig } = await import("@/services/live/source-status");
      runtimeConfig = await getSupabasePublicConfig();
    } catch (error) {
      console.error("supabase runtime config lookup failed", error);
      // Left undefined rather than null: a transport failure is not an answer,
      // and the next call should be free to ask again.
      return undefined;
    }
  }

  return runtimeConfig ? build(runtimeConfig.url, runtimeConfig.publishableKey) : undefined;
}

export function getClient(): SupabaseClient | undefined {
  // Server-side rendering has no storage to persist a session into, and the
  // account layer is browser-only by design.
  if (typeof window === "undefined") return undefined;
  // Whatever a previous `ensureClient` already built counts here too: once the
  // server has supplied configuration, the synchronous callers can use it.
  if (cached) return cached;
  if (!isAccountsConfigured()) return undefined;
  return build(url, publishableKey);
}
