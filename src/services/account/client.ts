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
// Pinned ahead of the build-time values, which name the project that stopped
// answering. See `services/supabase-project.ts`.
import { PINNED_SUPABASE } from "../supabase-project";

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
const url = PINNED_SUPABASE?.url ?? import.meta.env.VITE_SUPABASE_URL ?? "";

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
  PINNED_SUPABASE?.publishableKey ??
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  "";

/**
 * Accounts are optional. With no project configured prop still runs — search,
 * research and profiles are unaffected, and saved profiles fall back to this
 * browser. So this returns `undefined` rather than throwing, and every caller
 * treats a missing client as "not signed in" instead of an error state.
 *
 * BUILD-TIME ONLY, WHICH IS WHY IT IS NOT THE ANSWER ON ITS OWN. See
 * `configuredState` below: on a host that supplies configuration as runtime
 * secrets this is false on a perfectly well-configured deployment.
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

/**
 * Whether the last attempt to ask the server FAILED, as opposed to answering.
 *
 * A REQUEST THAT DID NOT COMPLETE IS NOT A FINDING, and this is § Live sources
 * rule 6 reaching the account layer. Without this flag a transport fault is
 * indistinguishable from "this deployment has no account service", and the
 * screen states the second — a definite refusal produced by a question that was
 * never answered.
 *
 * It is deliberately NOT sticky: `runtimeConfig` stays `undefined` after a
 * failure, so the next call is free to ask again and this clears.
 */
let lookupFailed = false;

/**
 * The in-flight lookup, so concurrent callers share ONE request.
 *
 * `runtimeConfig` is only set when the answer ARRIVES, so every caller that
 * starts before then sees `undefined` and asks again: the account page alone
 * fired three identical requests on mount, and a page with the logo panel and
 * the design index on it fires more. Remembering the result is not enough —
 * the promise has to be the thing that is shared.
 */
let inFlight: Promise<{ url: string; publishableKey: string } | null> | undefined;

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
 * FOUR STATES, BECAUSE THREE OF THEM ARE NOT "NO".
 *
 * `isAccountsConfigured` was the whole answer once, and it reads BUILD-TIME
 * values only. On a host that supplies configuration as runtime secrets — which
 * is how this deployment supplies every other credential — it is false on a
 * project that is configured perfectly well. So `/account` printed "Accounts
 * are not configured here" and the menu toasted the same, on a deployment where
 * `ensureClient` would have produced a working client on the first ask.
 *
 * That is this codebase's oldest failure arriving at the last feature that had
 * not met it: a request that never ran, presented as a finding. The logo
 * allowance hit it and got `ensureClient`; the design index hit it and got a
 * discriminated page result; the account layer was left synchronous on the
 * grounds that it was dormant, and stayed dormant because of it.
 *
 * - `checking` — the server has not answered yet. Claim nothing.
 * - `ready` — a client exists or can be built.
 * - `absent` — asked, and this deployment genuinely has no account service.
 * - `unreachable` — asked, and the request did not complete. Not the same as
 *   `absent`, and saying so is the entire point of the split.
 */
export type ConfiguredState = "checking" | "ready" | "absent" | "unreachable";

export function configuredState(): ConfiguredState {
  if (cached || isAccountsConfigured()) return "ready";
  if (runtimeConfig === null) return "absent";
  if (lookupFailed) return "unreachable";
  return "checking";
}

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
 * Async because a network call cannot be anything else.
 */
export async function ensureClient(): Promise<SupabaseClient | undefined> {
  if (typeof window === "undefined") return undefined;
  if (cached) return cached;
  if (isAccountsConfigured()) return build(url, publishableKey);

  if (runtimeConfig === undefined) {
    inFlight ??= (async () => {
      const { getSupabasePublicConfig } = await import("@/services/live/source-status");
      return await getSupabasePublicConfig();
    })();

    try {
      runtimeConfig = await inFlight;
      lookupFailed = false;
    } catch (error) {
      console.error("supabase runtime config lookup failed", error);
      // Left undefined rather than null: a transport failure is not an answer,
      // and the next call should be free to ask again. The flag is what lets a
      // screen say "could not check" instead of "not configured".
      lookupFailed = true;
      return undefined;
    } finally {
      // Cleared either way: a settled answer lives in `runtimeConfig`, and a
      // failure must leave the next caller free to start a fresh request.
      inFlight = undefined;
    }
  }

  return runtimeConfig ? build(runtimeConfig.url, runtimeConfig.publishableKey) : undefined;
}

/**
 * The settled answer, asking the server when the build had nothing.
 *
 * Every caller that renders a claim about accounts goes through this rather
 * than `configuredState`, which is only the best answer available right now.
 */
export const resolveConfigured = async (): Promise<ConfiguredState> => {
  await ensureClient();
  return configuredState();
};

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
