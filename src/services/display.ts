/**
 * Presentation-only formatting. Pure, and `now` is always an argument.
 *
 * Nothing here touches a register value: status, owner names and jurisdictions
 * are normalized in `normalize.ts` and that stays the only place. What this
 * module does is decide how an already-normalized value READS — which is a
 * different question and one the domain has no opinion about.
 *
 * `now` is passed in rather than read from the clock so every rule below is
 * testable at a fixed instant, and so a component can render the same string
 * twice without it changing underneath.
 */

import { normalizeOwnerName } from "./normalize";
import type { EntityAlias } from "@/domain/types";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Calendar days between two instants, in the reader's own timezone. */
function daysApart(then: Date, now: Date): number {
  const a = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

export type DayBucket = "today" | "yesterday" | "earlier";

export const DAY_BUCKET_LABEL: Record<DayBucket, string> = {
  today: "Today",
  yesterday: "Yesterday",
  earlier: "Earlier",
};

/**
 * Which heading a history row files under.
 *
 * Eight rows each carrying "2026-08-23" is eight repetitions of one fact. A
 * heading states it once and gives the row its full width back — and past
 * yesterday a heading stops helping, so `earlier` rows carry `shortDate`.
 */
export function dayBucket(iso: string, now: Date): DayBucket {
  const days = daysApart(new Date(iso), now);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return "earlier";
}

/**
 * Rows under their day heading, in `today → yesterday → earlier` order, with
 * empty buckets omitted so a heading never sits over nothing.
 *
 * Input order is preserved inside each bucket — the store already holds the
 * history newest-first and re-sorting it here would be a second opinion about
 * an order the store already has one about.
 */
export function groupByDay<T extends { at: string }>(
  rows: readonly T[],
  now: Date,
): [DayBucket, T[]][] {
  const buckets: [DayBucket, T[]][] = [
    ["today", []],
    ["yesterday", []],
    ["earlier", []],
  ];
  for (const row of rows) {
    const bucket = dayBucket(row.at, now);
    buckets.find(([name]) => name === bucket)?.[1].push(row);
  }
  return buckets.filter(([, rowsIn]) => rowsIn.length > 0);
}

/** `Aug 21`, or `Aug 21, 2025` once the year stops being obvious. */
export function shortDate(iso: string, now: Date): string {
  const date = new Date(iso);
  const month = MONTHS[date.getMonth()] ?? "";
  const stem = `${month} ${date.getDate()}`;
  return date.getFullYear() === now.getFullYear() ? stem : `${stem}, ${date.getFullYear()}`;
}

/**
 * How stale something is, which is the figure a reader actually wants from a
 * verification timestamp.
 *
 * "Last verified 8/22/2026, 9:05:58 PM" claimed a precision no verification
 * has — the register was queried over some seconds and answers for a day. The
 * exact stamp still travels, in a `title`, for anyone who needs it.
 */
export function relativeTime(iso: string, now: Date): string {
  const then = new Date(iso);
  const seconds = Math.round((now.getTime() - then.getTime()) / 1000);
  if (seconds < 0) return "just now";
  if (seconds < 60) return "moments ago";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = daysApart(then, now);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return shortDate(iso, now);
}

/** The full stamp, for the `title` the relative form hides. */
export function exactTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * What the register's own status wording ADDS to the pill beside it.
 *
 * EVERY RECORD SURFACE SAID ITS STATUS TWICE, AND A LANDSCAPE ROW SAID IT
 * THREE TIMES. A pill reading "Registered" sat directly beside the register's
 * own wording, which for most records is the word "Registered" — so the line
 * read `Registered  Registered`, which looks like a rendering fault rather
 * than like two facts. On an abandoned mark it read `Abandoned  Abandoned —
 * Failure to Respond`, where only the qualifier was new.
 *
 * This is `collapseRepeatedName`'s rule arriving at a status: the same fact
 * printed twice is one fact, and the copy that survives is the one that says
 * more. Display only — invariant 6 keeps the register's own string on
 * `nativeStatuses`, and the register's own CASING is kept here too, because
 * lowercasing it would be Bird editing a value it did not write.
 *
 * Returns `undefined` when the wording adds nothing, so a caller renders no
 * second element rather than an empty one.
 */
export function statusAdds(native: string | undefined, label: string): string | undefined {
  const value = (native ?? "").trim();
  if (!value) return undefined;

  const lead = label.trim().toLowerCase();
  const lower = value.toLowerCase();
  if (lower === lead) return undefined;

  // Only a LEADING repeat is stripped, and only when a separator follows it —
  // "Abandoned — Failure to Respond" is the pill plus a qualifier, while
  // "Abandonment notice" merely starts with the same letters and is its own
  // sentence.
  if (lower.startsWith(lead)) {
    const rest = value.slice(lead.length).replace(/^\s*[—–\-:·]\s*/, "");
    if (rest && rest.length !== value.length) return rest;
  }

  return value;
}

/**
 * The canonical name is worth printing only when it says something the title
 * did not.
 *
 * The header rendered "GoDaddy Media Temple Inc." and then "Canonical / legal
 * name: GoDaddy Media Temple Inc." directly underneath it. Compared on the
 * normalized owner key rather than on the raw strings, so a casing or
 * punctuation difference — which is what the register's two spellings of one
 * company usually amount to — does not resurrect the line.
 */
export function canonicalAdds(displayName: string, canonicalName: string): boolean {
  return normalizeOwnerName(displayName) !== normalizeOwnerName(canonicalName);
}

/**
 * "APPLE INC. APPLE INC." → "Apple Inc." — a name the register printed twice.
 *
 * USPTO's `firstApplicantName` sometimes carries the applicant's name doubled,
 * and prop passed it straight through: the patent record page read "Back to
 * APPLE INC. APPLE INC." above a button reading "View APPLE INC. APPLE INC.".
 * That is § A repeated fact is one fact, arriving from the register rather than
 * from prop's own layout — but a reader cannot tell the difference, and one of
 * the two copies is noise either way.
 *
 * COLLAPSED FOR DISPLAY ONLY. The doubled string is what the register actually
 * published, so invariant 6 keeps it on `SourceRecord.nativeOwnerName` and on
 * the owner; this is `display.ts` deciding how an already-recorded value READS,
 * which is the one thing this module is for.
 *
 * THE HALVES ARE COMPARED NORMALIZED AND THE FIRST SPELLING SURVIVES, the same
 * two rules `visibleAliases` follows: "Apple Inc. APPLE INC." is one doubling
 * in two spellings, and what appears on screen is still a string some register
 * printed rather than a normalized reconstruction.
 *
 * DELIBERATELY CONSERVATIVE — at least two words a side. "Hubba Hubba" is a
 * real name and a plausible mark; "APPLE INC. APPLE INC." is not a company.
 * The cost is that a doubled ONE-word applicant ("Google Google") is left
 * alone, which is the right way round: showing a register's own oddity is a
 * blemish, and truncating a real company's name is a wrong answer.
 */
export function collapseRepeatedName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 4 || words.length % 2 !== 0) return name.trim();

  const half = words.length / 2;
  const first = words.slice(0, half).join(" ");
  const second = words.slice(half).join(" ");

  const key = normalizeOwnerName(first);
  if (!key || key !== normalizeOwnerName(second)) return name.trim();
  return first;
}

export interface VisibleAliases {
  /** Aliases that survive de-duplication, in their first-recorded spelling. */
  values: string[];
  /** The kind, when every surviving alias shares one — otherwise undefined. */
  sharedKind?: EntityAlias["kind"] | undefined;
}

/**
 * The aliases worth showing.
 *
 * The register recorded "Media Temple, Inc." and "MEDIA TEMPLE, INC." as two
 * legal aliases of one company; printed side by side they read as noise that
 * the reader has to check character by character before concluding they are the
 * same string. `normalizeOwnerName` already collapses them to one key — that is
 * what invariant 5 puts it there for — so the display collapses on it too.
 *
 * Anything normalizing to the entity's own display name is dropped: an alias
 * that repeats the title is the canonical-name line's mistake in another place.
 *
 * The source-native spelling is preserved, as invariant 6 requires: the FIRST
 * recorded spelling survives rather than a normalized one, so what appears on
 * screen is a string some register actually printed.
 */
export function visibleAliases(
  displayName: string,
  aliases: readonly EntityAlias[],
): VisibleAliases {
  const seen = new Set([normalizeOwnerName(displayName)]);
  const kept: EntityAlias[] = [];
  for (const alias of aliases) {
    const key = normalizeOwnerName(alias.value);
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    kept.push(alias);
  }
  const kinds = new Set(kept.map((a) => a.kind));
  return {
    values: kept.map((a) => a.value),
    /*
      Set when every survivor carries the same kind, which tells the caller a
      PER-ALIAS tag would distinguish nothing — "(legal) · (legal)" was the
      header printing one fact twice and calling it two. The caller may still
      say it once where it means something ("formerly"), and must not where it
      does not ("legal" is what a register name is).
    */
    sharedKind: kinds.size === 1 ? kept[0]?.kind : undefined,
  };
}

/**
 * A typed value, shortened for a row that has one line to say it in.
 *
 * AN ADDRESS DROPS ITS SCHEME. `https://news.bloomberglaw.com/b…` spent a third
 * of a history row on eight characters every URL carries, and truncated away
 * the path that would have distinguished it from the next one — so the row was
 * mostly punctuation and the identifying part was the bit that got cut. The
 * host is what names the publication, which is what a reader recognises.
 *
 * DISPLAY ONLY. The stored query keeps its scheme, because that is what
 * `readIntent` reads and what `?q=` re-runs — the same rule
 * `collapseRepeatedName` follows for a register's own doubled string.
 */
export function shortenTyped(value: string): string {
  const typed = value.trim();
  if (!/^https?:\/\//i.test(typed)) return typed;
  return typed.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}
