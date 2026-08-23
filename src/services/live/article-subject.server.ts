/**
 * Ranks an article URL's candidate names. Server-only: this spends a credential.
 *
 * Goes through `askVision`, which owns the vendor chain, the schema dialects and
 * the no-retry rule. The request carries NO image — same arrangement as
 * `portfolio-reading.server.ts`, and for the same reason: one place where a
 * metered call is made, one failure vocabulary, and one guarantee that a vendor
 * is never asked twice for the same answer.
 *
 * It sends the ADDRESS and prop's own extracted candidates, and nothing else.
 * The page is never retrieved — see `article-subject.ts`.
 */
import { askVision } from "./vision.server";
import {
  fallbackSubject,
  selectSubject,
  SUBJECT_PROMPT,
  SUBJECT_SCHEMA,
  type ArticleSubjectOutcome,
} from "./article-subject";

/**
 * Room for the answer.
 *
 * The answer is a short list of words, but the cap covers REASONING on a GPT-5
 * model and the reasoning runs first — a budget sized for the output comes back
 * billed, empty, and indistinguishable from "the model had no opinion".
 */
const SUBJECT_TOKENS = 2_000;

/**
 * Ranks the candidates, or falls back to prop's own order.
 *
 * NEVER RETURNS NOTHING WHEN THERE ARE CANDIDATES. A model that declines must
 * not take the deterministic answer down with it: the reader pasted an address
 * prop can read, and the names in it are prop's to offer whether or not a
 * vendor is configured. `degraded` says which happened, so the screen can stop
 * claiming a ranking it did not get.
 */
export async function rankArticleSubject(
  url: string,
  candidates: readonly string[],
  repeated: readonly string[],
  signal?: AbortSignal | undefined,
): Promise<ArticleSubjectOutcome> {
  const fallback = fallbackSubject(candidates, repeated);
  if (candidates.length === 0) return { ranking: undefined, degraded: true, attempts: [] };

  // One candidate is not a ranking. Spending a metered call to sort a list of
  // one is the kind of cost nobody notices until the bill.
  if (candidates.length === 1) return { ranking: fallback, degraded: false, attempts: [] };

  const { answer, attempts } = await askVision(
    {
      images: [],
      prompt: `${SUBJECT_PROMPT}\n\nAddress: ${url}\n\nCandidates (publisher last): ${JSON.stringify(candidates)}`,
      schema: SUBJECT_SCHEMA,
      schemaName: "article_subject_ranking",
      maxTokens: SUBJECT_TOKENS,
    },
    signal,
  );

  const ranking = answer ? selectSubject(answer.value, candidates, answer.model) : undefined;
  return ranking
    ? { ranking, degraded: false, attempts }
    : { ranking: fallback, degraded: true, attempts };
}
