/**
 * The Supabase project Bird runs against, pinned in source.
 *
 * WHY IN SOURCE AND NOT A SECRET. The Lovable Cloud database this deployment
 * was configured with stopped answering, and the host injects that project's
 * address in TWO places nothing here can override from outside: as runtime
 * `SUPABASE_*` values the server reads, and as build-time `VITE_SUPABASE_*`
 * values substituted into the browser bundle. A secret set in the editor
 * reaches only the first, so the browser — accounts, the logo allowance — would
 * have gone on calling a dead project. Pinning it here reaches both.
 *
 * BOTH VALUES ARE PUBLIC BY DESIGN. A project URL and a publishable key are
 * what every visitor's browser holds already; row-level security is what
 * guards the data. The service-role key is a different object and never
 * appears here — `server-only.test.ts` refuses it in client-reachable code.
 *
 * THE OPERATOR CAN STILL OVERRIDE IT. `PROP_SUPABASE_URL` and
 * `PROP_SUPABASE_PUBLISHABLE_KEY` are read before this on the server, so moving
 * back is setting those two (for the server) and editing this file (for the
 * browser). Set `PINNED_SUPABASE` to `undefined` to fall back to whatever the
 * host injects, which is the arrangement before the move.
 *
 * The project is shared with other applications by choice; everything Bird
 * owns there is prefixed `prop_`, the rule § Supabase sets for exactly this.
 */
export const PINNED_SUPABASE: { url: string; publishableKey: string } | undefined = {
  url: "https://qxicmbqqyedtggaowvrr.supabase.co",
  publishableKey: "sb_publishable_2DraoIRP7pOVEWa6syJeFQ_iA6qyw5M",
};
