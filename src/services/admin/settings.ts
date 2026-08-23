/**
 * Settings the operator controls. Pure — the keys, the shape, the defaults.
 *
 * A SETTING IS DECLARED HERE AND NOWHERE ELSE, so a screen cannot invent one and
 * a panel cannot offer one the app does not read. `SETTING_SPEC` is the whole
 * surface: its keys are the only rows the writer will accept, which is what
 * keeps a `security definer` write path from becoming "set any column to
 * anything".
 *
 * The DEFAULTS are what the site does when the store cannot be reached at all —
 * no Supabase configured, a network failure, a fresh deployment. They are
 * deliberately the quiet answer in every case: a setting that fails open would
 * make an outage look like a decision somebody made.
 */

export interface SettingSpec {
  label: string;
  /** What turning it on actually does, printed in the panel. */
  detail: string;
  default: boolean;
}

export const SETTING_SPEC = {
  coverage_note_in_footer: {
    label: "Coverage note in the footer",
    detail:
      "Adds prop's detailed coverage note to the footer on every screen. Off by default — the footer already carries the standing coverage line and the legal-advice disclaimer, so this is the long form rather than the only form.",
    default: false,
  },
} as const satisfies Record<string, SettingSpec>;

export type SettingKey = keyof typeof SETTING_SPEC;

export type SiteSettings = Record<SettingKey, boolean>;

export const SETTING_KEYS = Object.keys(SETTING_SPEC) as SettingKey[];

export const isSettingKey = (value: string): value is SettingKey =>
  Object.prototype.hasOwnProperty.call(SETTING_SPEC, value);

/** What the site does when the store cannot be read. */
export const DEFAULT_SETTINGS: SiteSettings = Object.fromEntries(
  SETTING_KEYS.map((key) => [key, SETTING_SPEC[key].default]),
) as SiteSettings;

/**
 * Rows from the store, folded onto the declared keys.
 *
 * An unknown key in the table is IGNORED rather than passed through — the app
 * reads settings it declares, so a row left behind by an older deployment
 * cannot reach a component. A declared key the table has no row for falls back
 * to its default, which is the fresh-database case.
 */
export function readSettings(rows: readonly { key: string; value: unknown }[]): SiteSettings {
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (!isSettingKey(row.key)) continue;
    // jsonb `true` arrives as a boolean; anything else is not a value this
    // setting can take, so the default stands rather than a coerced guess.
    if (typeof row.value === "boolean") settings[row.key] = row.value;
  }
  return settings;
}
