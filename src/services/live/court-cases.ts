/**
 * Federal intellectual-property lawsuits, from CourtListener's RECAP archive.
 * Pure — the query, the mappers and every sentence a page says.
 * `court-cases.server.ts` makes the requests.
 *
 * WHY THIS EXISTS. When a brand is in the news it is usually because somebody
 * sued somebody, and the first thing anybody searches is the caption — "Fizz v.
 * Instacart". A page per case, titled the way people search and linked to each
 * party's register record, is the litigation half of what Justia does.
 *
 * WHAT IS SHOWN IS THE DOCKET'S STRUCTURE, NEVER THE PLEADINGS. Caption, court,
 * docket number, the dates, the nature of suit and the parties with the roles
 * the court gave them — every one a labelled field on the docket. The complaint
 * is not opened, summarised or quoted, and nothing here says who is right, who
 * will win, or what anybody alleged: § Out of scope, and the same bargain
 * § What the letter set out strikes against an office action.
 *
 * CourtListener is the Free Law Project's free archive of PACER dockets. Its
 * API needs a token on every search; without one, federal cases are
 * `not-checked` and a page says the source was not reached — never "no cases".
 */

export const COURTLISTENER = "https://www.courtlistener.com";

/** The IP natures of suit, by their PACER code. */
export type SuitKind = "trademark" | "patent" | "copyright";

export const SUIT_CODES: Record<string, SuitKind> = {
  "820": "copyright",
  "830": "patent",
  "835": "patent",
  "840": "trademark",
};

/** `840 Trademark` → `trademark`. Reads the code first, the word as a fallback. */
export function suitKind(natureOfSuit: string | undefined): SuitKind | undefined {
  if (!natureOfSuit) return undefined;
  const code = /\b(8[234][05])\b/.exec(natureOfSuit)?.[1];
  if (code && SUIT_CODES[code]) return SUIT_CODES[code];
  if (/trademark/i.test(natureOfSuit)) return "trademark";
  if (/patent/i.test(natureOfSuit)) return "patent";
  if (/copyright/i.test(natureOfSuit)) return "copyright";
  return undefined;
}

export const SUIT_LABEL: Record<SuitKind, string> = {
  trademark: "Trademark",
  patent: "Patent",
  copyright: "Copyright",
};

/**
 * The search for recent IP dockets. `type=d` is dockets without their nested
 * documents — what a list needs, at a fraction of the payload.
 *
 * EVERY FILTER IS IN `q`. CourtListener's v4 documentation routes filtering
 * through its query operators on camelCase fields (`suitNature`, `dateFiled`)
 * rather than through named parameters, so nothing here is a parameter Bird
 * would have to guess the name of. The range is inclusive of the start day.
 */
export function recentSearchUrl(
  filedAfter: string,
  kinds: SuitKind[] = ["trademark", "patent", "copyright"],
): string {
  const codes = Object.entries(SUIT_CODES)
    .filter(([, kind]) => kinds.includes(kind))
    .map(([code]) => code);
  const params = new URLSearchParams({
    type: "d",
    q: `suitNature:(${codes.join(" OR ")}) AND dateFiled:[${filedAfter} TO *]`,
    order_by: "dateFiled desc",
  });
  return `${COURTLISTENER}/api/rest/v4/search/?${params.toString()}`;
}

/** `days` before `now`, as an ISO date. `now` is an argument so tests are fixed. */
export function daysBefore(now: Date, days: number): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

/* ---------- the shapes ---------- */

export interface CaseParty {
  name: string;
  /** The role the court recorded — "Plaintiff", "Defendant", "Counter Claimant". */
  roles: string[];
}

export interface CourtCase {
  docketId: string;
  courtId: string;
  /** "N.D. Cal." — the citation form, how a caption names a court. */
  courtCitation?: string | undefined;
  courtName?: string | undefined;
  caseName: string;
  docketNumber?: string | undefined;
  filed?: string | undefined;
  terminated?: string | undefined;
  natureOfSuit?: string | undefined;
  kind?: SuitKind | undefined;
  cause?: string | undefined;
  judge?: string | undefined;
  parties: CaseParty[];
  /** CourtListener's last change to the docket, for a sitemap's `lastmod`. */
  modified?: string | undefined;
  /**
   * False when the party list was not retrieved — the allowance ran out or the
   * request failed. An empty `parties` then means "not asked", never "none".
   */
  partiesRetrieved?: boolean | undefined;
}

export type CourtCaseResult =
  | ({ outcome: "found" } & CourtCase)
  | { outcome: "absent" }
  /** Not searched: no token, or the request did not complete. Never "no case". */
  | { outcome: "unavailable" };

export interface RecentCases {
  /** `null` — the source was not reached. An empty array is a real empty week. */
  cases: CourtCase[] | null;
  since: string;
}

/* ---------- mappers ---------- */

type Json = Record<string, unknown>;

const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : undefined;

const isoDay = (v: unknown): string | undefined => str(v)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];

/** The court id out of a hyperlinked field: `…/courts/cand/` → `cand`. */
const courtIdOf = (v: unknown): string | undefined =>
  str(v)?.match(/\/courts\/([a-z0-9]+)\/?$/)?.[1] ??
  (str(v)?.match(/^[a-z0-9]+$/) ? str(v) : undefined);

/**
 * One search hit. Defensive throughout: a row missing its docket id or its
 * caption cannot become a page, so it is dropped rather than invented.
 */
export function fromSearchHit(hit: Json): CourtCase | undefined {
  const docketId = str(hit["docket_id"]);
  const courtId = str(hit["court_id"]);
  const caseName = str(hit["caseName"]) ?? str(hit["case_name"]);
  if (!docketId || !/^\d+$/.test(docketId) || !courtId || !caseName) return undefined;
  const nature = str(hit["suitNature"]);
  const parties = Array.isArray(hit["party"])
    ? (hit["party"] as unknown[]).flatMap((p) => (str(p) ? [{ name: str(p)!, roles: [] }] : []))
    : [];
  return {
    docketId,
    courtId,
    courtCitation: str(hit["court_citation_string"]),
    courtName: str(hit["court"]),
    caseName,
    docketNumber: str(hit["docketNumber"]),
    filed: isoDay(hit["dateFiled"]),
    terminated: isoDay(hit["dateTerminated"]),
    natureOfSuit: nature,
    kind: suitKind(nature),
    cause: str(hit["cause"]),
    judge: str(hit["assignedTo"]),
    parties,
    modified: isoDay(hit["date_modified"]) ?? isoDay(hit["timestamp"]),
  };
}

/** The docket record, `/dockets/{id}/`. */
export function fromDocket(docket: Json): Omit<CourtCase, "parties"> | undefined {
  const docketId = str(docket["id"]);
  const courtId = str(docket["court_id"]) ?? courtIdOf(docket["court"]);
  const caseName =
    str(docket["case_name"]) ?? str(docket["case_name_short"]) ?? str(docket["case_name_full"]);
  if (!docketId || !courtId || !caseName) return undefined;
  const nature = str(docket["nature_of_suit"]);
  return {
    docketId,
    courtId,
    caseName,
    docketNumber: str(docket["docket_number"]),
    filed: isoDay(docket["date_filed"]),
    terminated: isoDay(docket["date_terminated"]),
    natureOfSuit: nature,
    kind: suitKind(nature),
    cause: str(docket["cause"]),
    judge: str(docket["assigned_to_str"]),
    modified: isoDay(docket["date_modified"]),
  };
}

/** `/parties/?docket={id}` results. A party with no name is dropped. */
export function fromParties(results: unknown[]): CaseParty[] {
  const out: CaseParty[] = [];
  for (const row of results) {
    if (!row || typeof row !== "object") continue;
    const name = str((row as Json)["name"]);
    if (!name) continue;
    const types = (row as Json)["party_types"];
    const roles = Array.isArray(types)
      ? [
          ...new Set(
            types.flatMap((t) =>
              t && typeof t === "object" ? (str((t as Json)["name"]) ?? []) : [],
            ),
          ),
        ]
      : [];
    out.push({ name, roles });
  }
  return out;
}

/* ---------- what a page says ---------- */

const ROLE_ORDER = ["plaintiff", "petitioner", "defendant", "respondent"];

const roleRank = (p: CaseParty): number => {
  const role = p.roles.join(" ").toLowerCase();
  const i = ROLE_ORDER.findIndex((r) => role.includes(r));
  return i < 0 ? ROLE_ORDER.length : i;
};

/** Plaintiffs, then defendants, then everybody the docket names otherwise. */
export const orderedParties = (parties: CaseParty[]): CaseParty[] =>
  [...parties].sort((a, b) => roleRank(a) - roleRank(b));

const year = (iso: string | undefined) => iso?.slice(0, 4);

/**
 * `Fizz Social Corp. v. Maplebear Inc. — Trademark Lawsuit, N.D. Cal. 2025`.
 * The caption is the docket's own; the court and year are how a reader tells
 * one "Apple v. Samsung" from the next.
 */
export function caseTitle(c: CourtCase): string {
  const kind = c.kind ? `${SUIT_LABEL[c.kind]} Lawsuit` : "Federal Lawsuit";
  const where = [c.courtCitation, year(c.filed)].filter(Boolean).join(" ");
  return `${c.caseName} — ${kind}${where ? `, ${where}` : ""}`;
}

/**
 * One sentence of docket facts. Who the court lists on each side, where, when,
 * and the docket number — and nothing about what the case is about beyond its
 * nature of suit, because that is all a docket states.
 */
export function caseDescription(c: CourtCase, formatDate: (iso: string) => string): string {
  const kind = c.kind ? `${SUIT_LABEL[c.kind].toLowerCase()} ` : "";
  const court = c.courtName ?? c.courtCitation;
  const filed = c.filed ? ` filed ${formatDate(c.filed)}` : "";
  const where = court ? ` in the ${court.replace(/^the /i, "")}` : "";
  const number = c.docketNumber ? `, docket ${c.docketNumber}` : "";
  const status = c.terminated ? ` Terminated ${formatDate(c.terminated)}.` : "";
  return `${c.caseName} is a federal ${kind}case${filed}${where}${number}.${status} Parties as the court records them, with each party's US trademark record.`;
}

/** A caption as a URL segment, the same rule a Board caption follows. */
export function courtCaseSlug(caseName: string): string {
  return caseName
    .toLowerCase()
    .replace(/\bv\.\s/g, "v ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export const courtCasePath = (c: Pick<CourtCase, "courtId" | "docketId" | "caseName">): string => {
  const slug = courtCaseSlug(c.caseName);
  return `/case/${c.courtId}/${c.docketId}${slug ? `/${slug}` : ""}`;
};

/** A court id or a docket id as it may appear in Bird's own address. */
export const COURT_ID = /^[a-z0-9]{2,12}$/;
export const DOCKET_ID = /^\d{1,12}$/;

/** The caveat every case page carries. Never empty. */
export const CASE_LIMITS = [
  "This is the court's docket, not a judgment: a case being filed says nothing about whether any claim in it has merit or will succeed.",
  "Party names are as the court records them. Each party's trademark record is matched on spelling only, so a company the docket spells differently is not folded in — a search finds it.",
];

/* ---------- the stored row (`prop_court_cases`) ---------- */

export interface CourtCaseRow {
  docket_id: number;
  court_id: string;
  case_name: string;
  docket_number: string | null;
  court_name: string | null;
  court_citation: string | null;
  date_filed: string | null;
  date_terminated: string | null;
  nature_of_suit: string | null;
  suit_kind: SuitKind | null;
  cause: string | null;
  judge: string | null;
  parties: CaseParty[] | null;
  parties_retrieved_at: string | null;
  source_modified: string | null;
  retrieved_at?: string;
}

/**
 * A case as a row. `parties` is written only when they were RETRIEVED — a
 * search hit's bare name list carries no roles, and storing it would mark the
 * parties as asked for when they were not.
 */
export function toRow(c: CourtCase, partiesRetrieved: boolean): Omit<CourtCaseRow, "retrieved_at"> {
  return {
    docket_id: Number(c.docketId),
    court_id: c.courtId,
    case_name: c.caseName,
    docket_number: c.docketNumber ?? null,
    court_name: c.courtName ?? null,
    court_citation: c.courtCitation ?? null,
    date_filed: c.filed ?? null,
    date_terminated: c.terminated ?? null,
    nature_of_suit: c.natureOfSuit ?? null,
    suit_kind: c.kind ?? null,
    cause: c.cause ?? null,
    judge: c.judge ?? null,
    parties: partiesRetrieved ? c.parties : null,
    parties_retrieved_at: partiesRetrieved ? new Date().toISOString() : null,
    source_modified: c.modified ?? null,
  };
}

const opt = (v: string | null | undefined) => v ?? undefined;

export function fromRow(row: CourtCaseRow): CourtCase & { partiesRetrieved: boolean } {
  return {
    docketId: String(row.docket_id),
    courtId: row.court_id,
    caseName: row.case_name,
    docketNumber: opt(row.docket_number),
    courtName: opt(row.court_name),
    courtCitation: opt(row.court_citation),
    filed: opt(row.date_filed),
    terminated: opt(row.date_terminated),
    natureOfSuit: opt(row.nature_of_suit),
    kind: row.suit_kind ?? suitKind(row.nature_of_suit ?? undefined),
    cause: opt(row.cause),
    judge: opt(row.judge),
    parties: Array.isArray(row.parties) ? row.parties : [],
    partiesRetrieved: row.parties_retrieved_at !== null && Array.isArray(row.parties),
    modified: opt(row.source_modified),
  };
}
