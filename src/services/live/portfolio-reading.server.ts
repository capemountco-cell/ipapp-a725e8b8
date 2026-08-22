/**
 * Asks a model to read a portfolio. Server-only: this spends a credential.
 *
 * Goes through `askVision`, which owns the vendor chain, the schema dialects
 * and the no-retry rule. The name is about images because that is where it
 * started; the request here carries NO image and only text, which every vendor
 * in the chain accepts — reusing it keeps one place where a metered call is
 * made, one failure vocabulary, and one guarantee that a vendor is never asked
 * twice for the same answer.
 *
 * The digest is built on the CLIENT from a profile it already holds, so this
 * costs one model call and no re-retrieval. Nothing in the digest identifies
 * the entity — see the note in `portfolio-reading.ts` for why that is the whole
 * design and not an oversight.
 */
import { askVision } from "./vision.server";
import {
  normalizeReadingResult,
  READING_PROMPT,
  READING_SCHEMA,
  type PortfolioDigest,
  type ReadingOutcome,
} from "./portfolio-reading";

/**
 * Room for the answer.
 *
 * Generous for the same reason the logo reading is: on a GPT-5 model the cap
 * covers reasoning as well as the visible answer and the reasoning runs first,
 * so a budget sized for the output comes back billed and empty.
 */
const READING_TOKENS = 6_000;

/**
 * Reads one portfolio, or says which vendor declined and how.
 *
 * Returns no reading rather than a hedged one when nothing answered. A
 * placeholder sentence would be a description prop never made, sitting on the
 * screen looking exactly like one it did.
 */
export async function readPortfolioRecords(
  digest: PortfolioDigest,
  signal?: AbortSignal | undefined,
): Promise<ReadingOutcome> {
  const { answer, attempts } = await askVision(
    {
      images: [],
      // The digest is the entire evidence, handed over as data rather than
      // prose so the model cannot mistake prop's framing for a finding.
      prompt: `${READING_PROMPT}\n\nThe records:\n${JSON.stringify(digest, null, 1)}`,
      schema: READING_SCHEMA,
      schemaName: "record_reading_portfolio",
      maxTokens: READING_TOKENS,
    },
    signal,
  );

  const reading = answer ? normalizeReadingResult(answer.value, answer.model) : undefined;
  return reading ? { reading, attempts } : { attempts };
}
