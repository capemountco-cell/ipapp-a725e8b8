/**
 * The server functions behind `/case/...` and `/cases`. Client-reachable, so
 * every `.server` module is imported dynamically inside a handler — § Live
 * sources rule 2.
 */
import { createServerFn } from "@tanstack/react-start";
import type { CourtCaseResult, RecentCases } from "./court-cases";
import { COURT_ID, DOCKET_ID } from "./court-cases";
import type { BoardCaseResult } from "./ttab-proceeding";
import { boardCaseKind } from "./ttab-proceeding";

/** One party's trademark record on the register spine, by its exact spelling. */
export interface PartyPortfolio {
  name: string;
  slug: string;
  outcome: "found" | "absent" | "unavailable";
  count: number;
  truncated: boolean;
  sample: Array<{ serial: string; words: string }>;
}

export interface BoardCasePage {
  result: BoardCaseResult;
  portfolios: PartyPortfolio[];
}

export interface CourtCasePage {
  result: CourtCaseResult;
  portfolios: PartyPortfolio[];
}

export const getBoardCase = createServerFn({ method: "GET" })
  .inputValidator((number: string) => String(number))
  .handler(async ({ data: number }): Promise<BoardCasePage> => {
    if (!boardCaseKind(number)) return { result: { outcome: "absent" }, portfolios: [] };
    const { fetchBoardCase } = await import("./ttab-proceeding.server");
    const result = await fetchBoardCase(number);
    if (result.outcome !== "found") return { result, portfolios: [] };
    const { partyPortfolios } = await import("./party-portfolios.server");
    return { result, portfolios: await partyPortfolios(result.parties.map((p) => p.name)) };
  });

export const getCourtCase = createServerFn({ method: "GET" })
  .inputValidator((input: { court: string; docket: string }) => ({
    court: String(input.court),
    docket: String(input.docket),
  }))
  .handler(async ({ data }): Promise<CourtCasePage> => {
    if (!COURT_ID.test(data.court) || !DOCKET_ID.test(data.docket)) {
      return { result: { outcome: "absent" }, portfolios: [] };
    }
    const { fetchCourtCase } = await import("./court-cases.server");
    const result = await fetchCourtCase(data.court, data.docket);
    if (result.outcome !== "found") return { result, portfolios: [] };
    const { partyPortfolios } = await import("./party-portfolios.server");
    return { result, portfolios: await partyPortfolios(result.parties.map((p) => p.name)) };
  });

/** The last thirty days of federal IP filings Bird holds, up to two hundred. */
export const getRecentCases = createServerFn({ method: "GET" }).handler(
  async (): Promise<RecentCases> => {
    const { fetchRecentCases } = await import("./court-cases.server");
    return fetchRecentCases(new Date(), 30, 200);
  },
);
