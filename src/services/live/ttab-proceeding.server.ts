/**
 * The one request behind `/case/ttab/{number}`. `ttab-proceeding.ts` holds the
 * reasoning and the parse; this makes the call. No credential — TTABVUE is
 * server-rendered and public, which is why a Board page works on a deployment
 * with no key of any kind.
 */
import { requestText } from "./http.server";
import { isTtabvuePage } from "./ttab";
import {
  type BoardCaseResult,
  boardCaseKind,
  isEmptyBoardCase,
  parseBoardCase,
  proceedingUrl,
} from "./ttab-proceeding";

const LIMITS = { timeoutMs: 12_000, retries: 1 } as const;

export async function fetchBoardCase(number: string): Promise<BoardCaseResult> {
  const kind = boardCaseKind(number);
  if (!kind) return { outcome: "absent" };

  let page: string;
  try {
    page = await requestText(proceedingUrl(number, kind), LIMITS);
  } catch {
    return { outcome: "unavailable" };
  }

  // A page that is not TTABVUE's is not an answer about the Board.
  if (!isTtabvuePage(page)) return { outcome: "unavailable" };
  const parsed = parseBoardCase(page, number);
  // TTABVUE's branding with no proceeding header is not an answer either.
  if (!parsed) return { outcome: "unavailable" };
  if (isEmptyBoardCase(parsed)) return { outcome: "absent" };
  return { outcome: "found", ...parsed };
}
