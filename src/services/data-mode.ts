/**
 * Whether seeded demo data is offered alongside live records.
 *
 * Set `VITE_DEMO_DATA=off` to run the app against live registers ONLY. Nothing
 * seeded is searched, resolved or displayed — what is missing simply shows as
 * missing. That is the point: with demo data mixed in, a gap in live coverage is
 * invisible, because a seeded record fills the space where nothing real exists.
 *
 * This flag carries a `VITE_` prefix deliberately. Vite inlines `VITE_*` into
 * the client bundle, which is why no secret may ever have one — but this value
 * is a public display toggle, not a credential, and the UI needs it
 * synchronously to render the right empty states. `scripts/server-only.test.ts`
 * pins the allowed list so the prefix cannot quietly spread to a secret.
 */

const raw = ((import.meta.env as Record<string, string | undefined>)["VITE_DEMO_DATA"] ?? "")
  .trim()
  .toLowerCase();

/**
 * Demo data is on unless explicitly disabled. Defaulting to off would empty the
 * app for anyone without a key, which is a worse first run than a labelled
 * walkthrough.
 */
export const demoDataEnabled: boolean = !["off", "false", "0", "none", "no"].includes(raw);

/** True when the app is running against live registers only. */
export const liveOnly: boolean = !demoDataEnabled;

/**
 * Stated wherever a screen would otherwise show nothing, so an empty result
 * reads as a coverage limit rather than a finding about the register.
 */
export const LIVE_ONLY_NOTES = {
  trademarks:
    "US trademarks are searched through a third-party index of the USPTO register, because USPTO publishes no owner-name trademark search of its own. Each mark links to TSDR for verification, and completeness depends on that index — the count is a floor, not a guaranteed total.",
  international:
    "EUIPO, UKIPO and WIPO are not connected. Only US records are searched, so cross-border counterparts are invisible here rather than absent.",
  entities:
    "Entities are resolved from owners recorded on US patents and trademarks, including by mark text — so searching a brand can find the company behind it. A company with no US filings of either kind will not appear.",
} as const;
