/**
 * The Supabase half of short links. Server-only.
 *
 * Both calls go through the PUBLISHABLE key, which is correct and deliberate:
 * `prop_create_share` and `prop_resolve_share` are both granted to `anon`, and
 * both have to work on a deployment that has no service-role key. The table
 * itself grants nobody anything — the functions are the only door, and the
 * create one validates everything it is handed.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig } from "../live/credentials.server";

const client = () => {
  const config = supabasePublicConfig();
  if (!config) return undefined;
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: false },
  });
};

/** The code for this path — the existing one where there is one. */
export async function mintShareCode(path: string): Promise<string | null> {
  const supabase = client();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc("prop_create_share", { p_path: path });
  if (error) return null;
  return typeof data === "string" && data ? data : null;
}

/** The path a code points at, or nothing. */
export async function lookupShareCode(code: string): Promise<string | null> {
  const supabase = client();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc("prop_resolve_share", { p_code: code });
  if (error) return null;
  return typeof data === "string" && data ? data : null;
}
