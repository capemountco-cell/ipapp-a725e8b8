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
import type { AssignmentEvent, Candidate, SourceRecord } from "@/domain/types";
import { usptoOdpHeaders } from "./credentials.server";
import { requestJson } from "./http.server";
import type { MappedRecords, OdpAssignmentResponse, OdpSearchResponse } from "./uspto-patents";
import {
  applicantKeyFromEntityId,
  groupApplicants,
  toAssignmentEvents,
  toCandidates,
  toSourceRecords,
} from "./uspto-patents";

const BASE_URL = "https://api.uspto.gov/api/v1";
const APPLICANT_FIELD = "applicationMetaData.firstApplicantName";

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

/** Escapes a value for the ODP query syntax and wraps it as a phrase. */
const asPhrase = (value: string): string => `"${value.replace(/["\\]/g, " ").trim()}"`;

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
): Promise<Candidate[]> {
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

  return toCandidates(groupApplicants(response), term);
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
