/**
 * Candidate entities, merged across every live register prop can search.
 *
 * Entity resolution used to run on patent applicants alone, which had a blind
 * spot big enough to matter: a company holding only trademarks could not be
 * found at all. Most companies are in exactly that position.
 *
 * Both sources are the registers themselves rather than a business directory,
 * so candidates are ranked by who actually holds IP — not by who has the better
 * marketing. Searching a BRAND works because the trademark index matches mark
 * text: "Instagram" finds the INSTAGRAM registration and, through it, Instagram,
 * LLC. A patent facet cannot make that leap, since the applicant on Meta's
 * patents is Meta.
 */
import type { Candidate } from "@/domain/types";
import { normalizeOwnerName } from "../normalize";
import type { TrademarkOwnerGroup } from "./markbase";
import { LIVE_ENTITY_PREFIX } from "./uspto-patents";
import type { ApplicantGroup } from "./uspto-patents";

export interface LiveOwnerGroup {
  /** Owner normalization key. One key, one entity. */
  key: string;
  displayName: string;
  /** Every spelling either register uses, so the variance stays visible. */
  variants: string[];
  patents: number;
  trademarks: number;
}

/**
 * Merges patent applicants and trademark owners onto one key per entity.
 *
 * The merge is the whole point: a company appearing in both registers is ONE
 * candidate carrying both counts, not two rows the user has to reconcile.
 */
export function mergeOwnerGroups(
  patents: ApplicantGroup[],
  trademarks: TrademarkOwnerGroup[],
): LiveOwnerGroup[] {
  const merged = new Map<string, LiveOwnerGroup>();

  const upsert = (key: string, displayName: string, variants: string[]) => {
    const existing = merged.get(key);
    if (existing) {
      for (const variant of variants) {
        if (!existing.variants.includes(variant)) existing.variants.push(variant);
      }
      return existing;
    }
    const created: LiveOwnerGroup = {
      key,
      displayName,
      variants: [...variants],
      patents: 0,
      trademarks: 0,
    };
    merged.set(key, created);
    return created;
  };

  for (const group of patents) {
    upsert(group.key, group.displayName, group.variants).patents += group.applications;
  }
  for (const group of trademarks) {
    const entry = upsert(group.key, group.displayName, group.variants);
    entry.trademarks += group.marks;
    // Prefer the trademark register's spelling when it is the only source: it
    // records the owner as filed, where a patent applicant string is often an
    // abbreviated internal form.
    if (entry.patents === 0) entry.displayName = group.displayName;
  }

  return [...merged.values()].sort(
    (a, b) => b.patents + b.trademarks - (a.patents + a.trademarks) || a.key.localeCompare(b.key),
  );
}

/** "24 US patents · 15 US trademarks", omitting whichever is zero. */
function recordHint(group: LiveOwnerGroup): string {
  const parts: string[] = [];
  if (group.patents) {
    parts.push(`${group.patents} US patent application${group.patents === 1 ? "" : "s"}`);
  }
  if (group.trademarks) {
    parts.push(`${group.trademarks} US trademark record${group.trademarks === 1 ? "" : "s"}`);
  }
  return parts.join(" · ");
}

function entityTypeLabel(group: LiveOwnerGroup): string {
  if (group.patents && group.trademarks) return "Patent applicant & trademark owner";
  return group.patents ? "Patent applicant" : "Trademark owner";
}

/** Turns merged owner groups into the candidate cards the search screen renders. */
export function toLiveCandidates(groups: LiveOwnerGroup[], query: string): Candidate[] {
  const normalizedQuery = normalizeOwnerName(query);

  return groups.map((group) => {
    const exact = group.key === normalizedQuery;
    const prefix = !exact && group.key.startsWith(normalizedQuery);
    const spellings = group.variants.length;

    return {
      entityId: `${LIVE_ENTITY_PREFIX}${group.key}`,
      title: group.displayName,
      entityTypeLabel: entityTypeLabel(group),
      jurisdiction: "United States",
      aliases: spellings > 1 ? group.variants : [],
      summary:
        spellings > 1
          ? `Recorded on US register records under ${spellings} spellings, collapsed onto one owner.`
          : `Recorded on US ${group.patents && group.trademarks ? "patent and trademark" : group.patents ? "patent" : "trademark"} records.`,
      recordHint: recordHint(group),
      matchStrength: exact ? "high" : prefix ? "medium" : "low",
      /*
        A CANDIDATE CARD ALREADY PRINTS THE NAME, 20px ABOVE THIS LINE.

        Both of these opened by quoting `displayName` — which is the card's own
        heading — so a list of six candidates said six company names twice
        each, within thirty pixels. § What a screen says twice, multiplied by
        the length of the list. What the sentence is FOR is the relationship to
        what was typed, and that is all it says now.
      */
      matchReason: exact
        ? `Exact match on the owner name in the US registers.`
        : `Appears on US register records matching “${query}”.`,
      kind: "legal-entity",
    } satisfies Candidate;
  });
}
