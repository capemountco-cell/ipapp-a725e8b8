/**
 * Live USPTO Open Data Portal patent adapter.
 *
 * Verified against the live API on 2026-08-20. What it can and cannot do:
 *
 *   ✅ search applications by applicant name, including faceting, which is what
 *      makes real entity resolution possible
 *   ✅ retrieve recorded assignments for an application
 *   ❌ trademarks — USPTO publishes no API that lists a company's marks from an
 *      owner name, so this adapter never returns one. See README § Integrations.
 *
 * Requests carry the key via `X-API-KEY`; the key itself is read only by
 * credentials.server.ts and never leaves the server.
 */
import type { AssignmentEvent, SourceRecord } from "@/domain/types";
import { usptoOdpHeaders } from "./credentials.server";
import { requestJson } from "./http.server";
import { printNumber } from "./patent-drawing";
import type {
  ApplicantGroup,
  MappedRecords,
  OdpAssignmentResponse,
  OdpSearchResponse,
  PatentKind,
} from "./uspto-patents";
import {
  applicantKeyFromEntityId,
  asPhraseValue,
  groupApplicants,
  liveEntityId,
  patentKindOf,
  titleQuery,
  toAssignmentEvents,
  toSourceRecords,
} from "./uspto-patents";

const BASE_URL = "https://api.uspto.gov/api/v1";
const APPLICANT_FIELD = "applicationMetaData.firstApplicantName";

/** The application number, which sits at the WRAPPER level rather than in the metadata. */
const APPLICATION_FIELD = "applicationNumberText";
/**
 * The GRANT number, which is a different series from the application number.
 *
 * A patent is cited by this and never by its application number — "US Patent
 * No. RE47,533" is what a news story, a filing and a press release all print —
 * so a lookup that only knew application numbers answered "the register holds
 * no application under this number" about a patent that plainly exists. That is
 * the register being contradicted, not consulted.
 */
const PATENT_NUMBER_FIELD = "applicationMetaData.patentNumber";

/**
 * Caps, because this API is rate-limited and a research job must not fan out
 * unboundedly. A portfolio larger than this is truncated, and the caller is
 * told how many were left out rather than being shown a silently short list.
 */
export const LIMITS = {
  /** Applications pulled into one profile. */
  applications: 100,
  /** Applications whose assignments are fetched — one request each. */
  assignmentLookups: 20,
  /** Concurrent assignment requests. */
  assignmentConcurrency: 4,
  /** Rows returned by a subject search. A page, not a corpus. */
  subjectResults: 50,
} as const;

export class UsptoNotConfiguredError extends Error {
  constructor() {
    super("USPTO_ODP_API_KEY is not set");
    this.name = "UsptoNotConfiguredError";
  }
}

function headers(): Record<string, string> {
  const auth = usptoOdpHeaders();
  if (!auth) throw new UsptoNotConfiguredError();
  return auth;
}

/*
  One escaper, shared with the title query in the pure module. Two copies of
  "how a value becomes a phrase" is one place for them to disagree about a
  quote character.
*/
const asPhrase = asPhraseValue;

/**
 * The search endpoint answers a query that matches nothing with
 * `404 "No matching records found"` rather than an empty result set. That is a
 * legitimate empty answer, not a failure, so it must not surface as an error —
 * otherwise searching for a company with no US patents breaks the screen
 * instead of showing "no results". Verified against the live API.
 */
async function search(body: unknown, signal?: AbortSignal | undefined): Promise<OdpSearchResponse> {
  try {
    return await requestJson<OdpSearchResponse>(`${BASE_URL}/patent/applications/search`, {
      method: "POST",
      headers: headers(),
      body,
      signal,
      timeoutMs: 20_000,
    });
  } catch (error) {
    if ((error as { status?: number }).status === 404) return { count: 0 };
    throw error;
  }
}

/* ---------- entity resolution ---------- */

/**
 * Resolves a query to candidate applicants using the register's own facet
 * counts, so the candidate list reflects who actually holds patents rather than
 * who merely shares a name.
 */
export async function resolveApplicants(
  query: string,
  signal?: AbortSignal | undefined,
): Promise<ApplicantGroup[]> {
  const term = query.trim();
  if (term.length < 2) return [];

  const response = await search(
    {
      q: `${APPLICANT_FIELD}:${asPhrase(term)}`,
      facets: [APPLICANT_FIELD],
      // Only the facet is needed here; a single row keeps the payload small.
      pagination: { offset: 0, limit: 1 },
    },
    signal,
  );

  return groupApplicants(response);
}

/* ---------- patent records ---------- */

export interface ApplicantPortfolio extends MappedRecords {
  /** Total the register reports, which may exceed what was retrieved. */
  totalAvailable: number;
  /** True when the portfolio was capped by `LIMITS.applications`. */
  truncated: boolean;
}

/**
 * Retrieves one applicant's patent applications.
 *
 * The applicant key is a normalization key, so the phrase search deliberately
 * matches every spelling variant the register holds — which is the point.
 */
export async function fetchApplicantPortfolio(
  entityId: string,
  retrievedAt: string,
  signal?: AbortSignal | undefined,
): Promise<ApplicantPortfolio> {
  const applicantKey = applicantKeyFromEntityId(entityId);
  if (!applicantKey) {
    return { records: [], skipped: 0, totalAvailable: 0, truncated: false };
  }

  const response = await search(
    {
      q: `${APPLICANT_FIELD}:${asPhrase(applicantKey)}`,
      pagination: { offset: 0, limit: LIMITS.applications },
    },
    signal,
  );

  const mapped = toSourceRecords(response, entityId, retrievedAt);
  const totalAvailable = response.count ?? mapped.records.length;

  return {
    ...mapped,
    totalAvailable,
    truncated: totalAvailable > LIMITS.applications,
  };
}

/* ---------- subject search ---------- */

export interface PatentSubjectSearch {
  records: SourceRecord[];
  /** The register's own total, which may exceed what was retrieved. */
  totalAvailable: number;
  truncated: boolean;
  /** Rows the mapper dropped for want of an essential field. */
  skipped: number;
}

/**
 * Patents whose TITLE contains a phrase.
 *
 * The endpoint was never limited to applicant search — `q` is field-scoped and
 * `inventionTitle` is indexed. prop simply never asked, so a query naming a
 * SUBJECT came back as a trademark landscape for a mark reading that whole
 * sentence.
 *
 * `undefined` means no credential, which the caller reports as `not-checked`.
 * An unconfigured register answering "no patents" is § Live sources rule 6
 * broken where it does the most damage — the reader asked specifically for
 * patents, so an empty answer reads as a finding rather than a gap.
 *
 * A search matching nothing answers `404`, which `search()` already absorbs as
 * a legitimately empty result rather than an error.
 */
export async function searchPatentSubject(
  term: string,
  retrievedAt: string,
  signal?: AbortSignal | undefined,
): Promise<PatentSubjectSearch | undefined> {
  const phrase = term.trim();
  if (phrase.length < 2) return undefined;
  if (!usptoOdpHeaders()) return undefined;

  const response = await search(
    {
      q: titleQuery(phrase),
      pagination: { offset: 0, limit: LIMITS.subjectResults },
    },
    signal,
  );

  /*
    NO ENTITY, so the records carry a synthetic id rather than a profile's.
    Deliberately NOT namespaced `usp:` — that prefix tells a route it can
    resolve a profile from the id, and there is no profile here. Same shape as
    the landscape's `tm-landscape`, and the same consequence: a row links to
    its APPLICANT through prop's own entity resolution rather than to a page
    that would answer "record not found".
  */
  const mapped = toSourceRecords(response, "patent-subject", retrievedAt);
  const totalAvailable = response.count ?? mapped.records.length;

  return {
    records: mapped.records,
    skipped: mapped.skipped,
    totalAvailable,
    truncated: totalAvailable > LIMITS.subjectResults,
  };
}

/* ---------- a brand's patents, through its recorded owner ---------- */

export interface BrandPatentSearch {
  /** The live entity the owner resolves to. A real profile, not a synthetic id. */
  entityId: string;
  /** The register's own spelling of the owner. */
  ownerName: string;
  /** Records answering the requested kind, or all of them when none was asked. */
  records: SourceRecord[];
  /** Applications retrieved before any kind filter. The honest denominator. */
  retrieved: number;
  /** The register's own total for this applicant, across every kind. */
  totalAvailable: number;
  /** Which kind was asked for, when the input said. */
  kind?: PatentKind | undefined;
  /**
   * Retrieved records whose kind the identifiers could not settle.
   *
   * REPORTED RATHER THAN ABSORBED. An ungranted application outside series 29
   * names no kind, so a filter cannot claim it either way — and a gap between
   * "prop retrieved 100" and "prop is showing 3" is the silence this codebase
   * keeps having to fix.
   */
  unknownKind: number;
  /** True when `LIMITS.applications` bound the retrieval. */
  truncated: boolean;
}

/**
 * Every patent held by the company the register records as owning a BRAND.
 *
 * This is the channel that answers "iPod design patents". The title search
 * cannot: a design patent is titled by the article it covers, so Apple's are
 * called "Electronic device". The owner route goes around that, and the link
 * it follows — IPOD is APPLE INC.'s mark — is a filing rather than a guess.
 * `brand-owner.ts` decides whether one owner dominates enough to follow.
 *
 * THE KIND FILTER RUNS OVER WHAT WAS RETRIEVED, AND THE CALLER MUST SAY SO.
 * `patentKindOf` reads series 29 and the `D` grant prefix off records prop
 * already holds, so no new field and no unverified query syntax is involved —
 * but it therefore narrows a PAGE rather than the register. `retrieved` and
 * `totalAvailable` both travel with the result for exactly that reason: "3
 * design patents" and "3 among the 100 prop retrieved of 20,431" are different
 * claims and only the second is true. Narrowing at the query is the next
 * improvement and needs a key to verify against the live endpoint.
 *
 * `undefined` means prop could not look — no credential — never "no patents".
 */
export async function searchBrandPatents(
  ownerName: string,
  retrievedAt: string,
  options: { kind?: PatentKind | undefined; signal?: AbortSignal | undefined } = {},
): Promise<BrandPatentSearch | undefined> {
  const name = ownerName.trim();
  if (!name) return undefined;
  if (!usptoOdpHeaders()) return undefined;

  /*
    The entity id is the REAL one, `usp:`-namespaced, because this owner does
    resolve to a profile — unlike a subject search, whose records carry a
    synthetic id precisely because they have none. So a row here can open the
    company rather than hand off to a search for its own name.
  */
  const entityId = liveEntityId(name);
  const applicantKey = applicantKeyFromEntityId(entityId);
  if (!applicantKey) return undefined;

  const response = await search(
    {
      q: `${APPLICANT_FIELD}:${asPhrase(applicantKey)}`,
      pagination: { offset: 0, limit: LIMITS.applications },
    },
    options.signal,
  );

  const mapped = toSourceRecords(response, entityId, retrievedAt);
  const totalAvailable = response.count ?? mapped.records.length;
  const kind = options.kind;

  const records = kind
    ? mapped.records.filter((record) => patentKindOf(record) === kind)
    : mapped.records;
  const unknownKind = kind
    ? mapped.records.filter((record) => patentKindOf(record) === undefined).length
    : 0;

  return {
    entityId,
    ownerName: name,
    records,
    retrieved: mapped.records.length,
    totalAvailable,
    ...(kind ? { kind } : {}),
    unknownKind,
    truncated: totalAvailable > LIMITS.applications,
  };
}

/* ---------- one application, by its number ---------- */

/**
 * FOUR OUTCOMES, LIKE THE MARK LOOKUP, because three of them are not "no
 * record". A 404 is the register ANSWERING; anything else is the request not
 * completing, and printing the second as the first is § Live sources rule 6
 * broken where a reader can least afford it — on a page they arrived at from a
 * link somebody sent them.
 *
 * `not-configured` is its own state rather than an error: with no key the
 * register was never asked, and a page that says "no such application" about a
 * search it did not run is the failure this codebase keeps meeting.
 */
export type PatentRecordOutcome =
  | { outcome: "found"; record: SourceRecord }
  | { outcome: "absent" }
  | { outcome: "unavailable"; reason: string }
  | { outcome: "not-configured" };

/**
 * One US patent application, retrieved by its application number.
 *
 * TWO ROUTES TO THE SAME RECORD, AND THAT IS NOT BELT-AND-BRACES. The direct
 * `GET /patent/applications/{id}` mirrors the assignment endpoint this adapter
 * has been calling since it shipped — `/{id}/assignment` — which is the
 * strongest evidence available that the collection is keyed by this identifier.
 * It could not be CONFIRMED from here: probed without a key, every path under
 * `/patent/applications/` answers `401`, including a deliberately invalid one,
 * so the gateway authenticates before it routes and the 401-means-exists rule
 * this codebase relies on cannot discriminate at that depth.
 *
 * So the search endpoint — the one shape prop has verified end to end — stands
 * behind it, and the ORDER OF CONCLUSIONS is what keeps a wrong guess safe:
 * `absent` is claimed only when a request COMPLETED and found nothing, and a
 * 404 from the direct route is not enough on its own, because a 404 is also
 * what a route that does not exist returns. Both paths failing is `unavailable`
 * — a gap — never "no such application". A page telling somebody a real filing
 * does not exist is the one outcome worth two requests to avoid.
 */
export async function lookupPatentApplication(
  applicationNumber: string,
  retrievedAt: string,
  signal?: AbortSignal | undefined,
): Promise<PatentRecordOutcome> {
  /*
    TWO KINDS OF NUMBER REACH THIS, and they are different series. An
    APPLICATION number is 7-8 digits behind a two-digit series code; a GRANT
    number may carry `RE`, `D` or `PP`, and is what anybody citing a patent
    actually writes. `printNumber` holds the spelling rules, every one of them
    probed against the live document endpoint.
  */
  const grant = printNumber(applicationNumber);
  const digits = applicationNumber.replace(/[^0-9]/g, "");
  const isApplication = /^\d{7,8}$/.test(digits);
  // Neither shape — a request that could only ever 400.
  if (!isApplication && !grant) return { outcome: "absent" };
  const number = digits;

  const headers = usptoOdpHeaders();
  if (!headers) return { outcome: "not-configured" };

  const asOutcome = (response: OdpSearchResponse): PatentRecordOutcome | undefined => {
    /*
      NO ENTITY YET. The record is mapped under the applicant's own live entity
      id, so the page can open the company that holds it — unlike a subject
      search, whose records carry a synthetic id precisely because the applicant
      is not resolved. `toSourceRecords` needs the id up front, so it is derived
      from the applicant the response carries.
    */
    const applicant =
      response.patentFileWrapperDataBag?.[0]?.applicationMetaData?.firstApplicantName?.trim();
    const entityId = applicant ? liveEntityId(applicant) : "patent-record";
    const record = toSourceRecords(response, entityId, retrievedAt).records[0];
    return record ? { outcome: "found", record } : undefined;
  };

  /** True when the request completed and the register simply held nothing. */
  let answeredEmpty = false;
  let reason = "the request did not complete";

  if (isApplication) {
    try {
      const direct = await requestJson<OdpSearchResponse>(
        `${BASE_URL}/patent/applications/${encodeURIComponent(number)}`,
        { headers, timeoutMs: 20_000, signal },
      );
      const found = asOutcome(direct);
      if (found) return found;
      answeredEmpty = true;
    } catch (error) {
      const status = (error as { status?: number }).status;
      // A 404 here is ambiguous — no such application, or no such route — so it
      // is carried to the search rather than concluded on.
      if (status !== 404 && error instanceof Error) reason = error.message;
    }
  }

  /*
    BY GRANT NUMBER FIRST WHEN THAT IS WHAT WAS HANDED OVER. A number carrying
    `RE`, `D` or `PP` is unambiguously a grant, and asking the application field
    for it can only ever answer nothing.
  */
  if (grant) {
    try {
      const byGrant = await search(
        {
          q: `${PATENT_NUMBER_FIELD}:${asPhraseValue(grant)}`,
          pagination: { offset: 0, limit: 1 },
        },
        signal,
      );
      const found = asOutcome(byGrant);
      if (found) return found;
      answeredEmpty = true;
    } catch (error) {
      if (error instanceof Error) reason = error.message;
    }
  }

  if (!isApplication) {
    return answeredEmpty ? { outcome: "absent" } : { outcome: "unavailable", reason };
  }

  try {
    const searched = await search(
      {
        q: `${APPLICATION_FIELD}:${asPhraseValue(number)}`,
        pagination: { offset: 0, limit: 1 },
      },
      signal,
    );
    const found = asOutcome(searched);
    if (found) return found;
    answeredEmpty = true;
  } catch (error) {
    if (error instanceof Error) reason = error.message;
  }

  return answeredEmpty ? { outcome: "absent" } : { outcome: "unavailable", reason };
}

/* ---------- assignments ---------- */

/**
 * Fetches recorded assignments for a bounded set of applications.
 *
 * The API exposes assignments per application only — they cannot be projected
 * into the search response — so this is inherently one request per record.
 * Hence the cap and the small concurrency window. A failure on one application
 * is swallowed: a missing chain of title degrades the profile, it should not
 * fail it.
 */
export async function fetchAssignments(
  records: SourceRecord[],
  signal?: AbortSignal | undefined,
): Promise<{ assignments: AssignmentEvent[]; checked: number; unchecked: number }> {
  const candidates = records
    .map((record) => record.applicationNumber)
    .filter((value): value is string => !!value);

  const toCheck = candidates.slice(0, LIMITS.assignmentLookups);
  const assignments: AssignmentEvent[] = [];

  for (let i = 0; i < toCheck.length; i += LIMITS.assignmentConcurrency) {
    const batch = toCheck.slice(i, i + LIMITS.assignmentConcurrency);
    const results = await Promise.all(
      batch.map(async (applicationNumber) => {
        try {
          const payload = await requestJson<OdpAssignmentResponse>(
            `${BASE_URL}/patent/applications/${encodeURIComponent(applicationNumber)}/assignment`,
            { headers: headers(), signal, timeoutMs: 15_000, retries: 1 },
          );
          return toAssignmentEvents(applicationNumber, payload);
        } catch {
          return [];
        }
      }),
    );
    assignments.push(...results.flat());
  }

  // One conveyance can be recorded against several applications; keep one event
  // and merge the identifiers so assignment counts do not double-count.
  const merged = new Map<string, AssignmentEvent>();
  for (const event of assignments) {
    const existing = merged.get(event.id);
    if (existing) {
      for (const identifier of event.appliesToIdentifiers) {
        if (!existing.appliesToIdentifiers.includes(identifier)) {
          existing.appliesToIdentifiers.push(identifier);
        }
      }
    } else {
      merged.set(event.id, event);
    }
  }

  return {
    assignments: [...merged.values()],
    checked: toCheck.length,
    unchecked: Math.max(0, candidates.length - toCheck.length),
  };
}
