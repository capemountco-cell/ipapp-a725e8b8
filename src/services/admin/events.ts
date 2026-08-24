/**
 * What the operator panel counts, and what it means when it cannot count.
 *
 * Pure — the kinds, the windows, the shapes, and the empty value. The Supabase
 * calls live in `events.server.ts`.
 *
 * THE `recorded` FLAG IS THE POINT OF THIS FILE. A panel that renders `0`
 * where nothing was ever counted is § Live sources rule 6 broken by a
 * dashboard: "nobody searched" and "nothing was recorded" are different facts
 * and only one of them is about the visitors. Every figure the panel prints
 * travels with the question of whether its source could be read at all, and the
 * screen prints a dash rather than a zero when it could not.
 */

/**
 * The kinds `readIntent` can choose, plus the bucket for anything it could not.
 *
 * MUST MATCH the list inside `prop_record_event`. The function validates
 * against its own copy — reaching a handler must not be the same as being able
 * to seed arbitrary categories into a table a screen groups by — so the two
 * lists are checked against each other by `events.test.ts` rather than trusted
 * to stay in step.
 */
export const EVENT_KINDS = [
  "entity",
  "url",
  "article",
  "serial",
  "registration",
  "list",
  "unsupported",
  "other",
] as const;

export type EventKind = (typeof EVENT_KINDS)[number];

export const isEventKind = (value: string): value is EventKind =>
  (EVENT_KINDS as readonly string[]).includes(value);

/** How each kind reads on screen. The register's own vocabulary, not jargon. */
export const KIND_LABEL: Record<EventKind, string> = {
  entity: "a name",
  url: "a web address",
  article: "a news article",
  serial: "a serial number",
  registration: "a registration number",
  list: "several terms",
  unsupported: "refused",
  other: "other",
};

export type EventPeriod = "24h" | "7d" | "30d";

export const PERIODS: { id: EventPeriod; label: string; hours: number; phrase: string }[] = [
  { id: "24h", label: "24 hours", hours: 24, phrase: "in the last 24 hours" },
  { id: "7d", label: "7 days", hours: 168, phrase: "in the last 7 days" },
  { id: "30d", label: "30 days", hours: 720, phrase: "in the last 30 days" },
];

export const periodFor = (id: string): (typeof PERIODS)[number] =>
  PERIODS.find((p) => p.id === id) ?? PERIODS[0]!;

export interface EngagementOverview {
  /**
   * Whether the store answered. FALSE is not "no activity" — it is "no answer",
   * which is why nothing below it may be printed as a number.
   */
  recorded: boolean;
  total: number;
  /** One entry per bucket, oldest first. The chart draws a bar per entry. */
  series: { at: string; n: number }[];
  kinds: { kind: EventKind; n: number }[];
  terms: { term: string; n: number }[];
}

/**
 * The value every failure path returns.
 *
 * Deliberately NOT `total: 0` with `recorded: true` — that shape is the lie
 * this module exists to prevent, and it is one careless spread away at every
 * call site, so the empty value is defined once here.
 */
export const NOT_RECORDED: EngagementOverview = {
  recorded: false,
  total: 0,
  series: [],
  kinds: [],
  terms: [],
};

/**
 * A term worth storing, or nothing.
 *
 * `unsupported` is the one kind whose input is NOT kept. It is the branch prop
 * takes when it has read the address and refuses to search it — a social
 * profile, most often — so the string is a link to a person rather than a name
 * somebody is clearing. The count of refusals is still recorded; the address is
 * not.
 *
 * Lower-cased and trimmed so "Orkut" and "orkut " are one row in a ranking; the
 * function repeats this server-side, because a validator that only runs in the
 * caller is a suggestion.
 */
export function storableTerm(kind: string, term: string): string | undefined {
  if (kind === "unsupported") return undefined;
  const clean = term.trim().toLowerCase().slice(0, 120);
  return clean.length > 0 ? clean : undefined;
}

/** Bars for the series, scaled to the tallest bucket. Pure, so it is testable. */
export function seriesBars(series: { at: string; n: number }[], height: number): number[] {
  const top = series.reduce((max, point) => Math.max(max, point.n), 0);
  // A flat floor rather than a proportional one: a bucket with no searches is a
  // real zero and should read as an empty slot, not as a short bar.
  if (top === 0) return series.map(() => 0);
  return series.map((point) =>
    point.n === 0 ? 0 : Math.max(3, Math.round((point.n / top) * height)),
  );
}

/**
 * The engagement read, plus the one usage prop already recorded.
 *
 * Lives HERE rather than beside the Supabase call so a component can name it:
 * `server-only.test.ts` rejects even an `import type` reaching into a `.server`
 * file, and the boundary is worth more than the convenience — the same reason
 * `LandscapeResult` sits in `mark-landscape.ts`.
 */
export interface OperatorEngagement extends EngagementOverview {
  /** Undefined when the count could not be read — never 0 for an unread source. */
  logoSearches?: number | undefined;
}
