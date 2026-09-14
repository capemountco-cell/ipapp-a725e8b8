/**
 * Asks a model to restate an office action. Server-only: this spends a
 * credential.
 *
 * Goes through `askVision`, which owns the vendor chain, the schema dialects
 * and the no-retry rule — the same door `portfolio-reading.server.ts` uses, and
 * for the same reason: one place where a metered call is made, one failure
 * vocabulary, and one guarantee that a vendor is never asked twice.
 *
 * IT RE-READS THE LETTER RATHER THAN TAKING IT FROM THE CLIENT, and that is the
 * design rather than a duplicated fetch. The digest is the examining attorney's
 * own prose, which is the one thing § What the letter set out will not put on a
 * screen — so it must never travel to the browser, not even as an argument on
 * its way back. Building it here means the paragraphs exist inside one request
 * and the client only ever holds the restatement.
 *
 * It costs two keyless requests and one metered call, and it runs only when a
 * reader asks. See `office-action-reading.ts` for why it is not automatic.
 */
import {
  type ActionReadingOutcome,
  ACTION_READING_PROMPT,
  ACTION_READING_SCHEMA,
  buildActionDigest,
  normalizeActionReading,
} from "./office-action-reading";
import { fetchActionText } from "./office-action.server";

/**
 * Room for the answer.
 *
 * Generous for the reason the other two readings are: on a GPT-5 model the cap
 * covers reasoning as well as the visible answer and the reasoning runs first,
 * so a budget sized for the output comes back billed and empty.
 */
const READING_TOKENS = 6_000;

/**
 * Restates one office action, or says which position in the chain declined.
 *
 * Returns no reading rather than a hedged one when nothing answered, and no
 * reading rather than a partial one when the letter could not be retrieved: a
 * placeholder sentence about somebody's own refusal would be a summary Bird
 * never made, sitting where one it did make would sit.
 */
export async function readOfficeAction(
  serial: string,
  issuedOn: string,
  signal?: AbortSignal,
): Promise<ActionReadingOutcome> {
  const letter = await fetchActionText(serial, issuedOn, signal);
  if (letter.outcome !== "found") return { attempts: [] };

  const digest = buildActionDigest(letter.outline, letter.lines);
  if (digest.body.length === 0) return { attempts: [] };

  const { askVision } = await import("./vision.server");
  const { answer, attempts } = await askVision(
    {
      images: [],
      // The letter is handed over as DATA rather than prose, so the model
      // cannot mistake Bird's framing for part of what USPTO wrote.
      prompt: `${ACTION_READING_PROMPT}\n\nThe letter:\n${JSON.stringify(digest, null, 1)}`,
      schema: ACTION_READING_SCHEMA,
      schemaName: "office_action_reading",
      maxTokens: READING_TOKENS,
    },
    signal,
  );

  // The authorities are the LETTER'S own, so a citation the letter never made
  // cannot reach a screen however confidently it was produced.
  const reading = answer
    ? normalizeActionReading(answer.value, letter.outline.authorities)
    : undefined;
  return reading ? { reading, attempts } : { attempts };
}
