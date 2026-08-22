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
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

/**
 * Accounts are optional. With no project configured prop still runs — search,
 * research and profiles are unaffected, and saved profiles fall back to this
 * browser. So this returns `undefined` rather than throwing, and every caller
 * treats a missing client as "not signed in" instead of an error state.
 */
export const isAccountsConfigured = (): boolean => url.length > 0 && publishableKey.length > 0;

let cached: SupabaseClient | undefined;

export function getClient(): SupabaseClient | undefined {
  // Server-side rendering has no storage to persist a session into, and the
  // account layer is browser-only by design.
  if (typeof window === "undefined") return undefined;
  if (!isAccountsConfigured()) return undefined;
  cached ??= createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // No email, no magic links, no OAuth: nothing ever arrives back through
      // a URL, so scanning every navigation for auth fragments is pure cost.
      detectSessionInUrl: false,
    },
  });
  return cached;
}
