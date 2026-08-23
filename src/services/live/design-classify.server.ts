/**
 * The classification request. Server-only: this spends a credential.
 *
 * One metered call per figurative mark, on top of the reading. It buys the step
 * that decides whether a search can find anything at all — measured against
 * eight real images, the word-lookup path it replaces put the right owner in
 * the pool twice and this puts it there five times. See `design-classify.ts`
 * for why the model is now allowed to choose a code, and for the check that
 * stops it choosing one USPTO does not publish.
 *
 * It is NOT asked for a screenshot or a photograph. `LogoReading.kind` decides,
 * and the caller skips this entirely for anything that is not a mark — a page
 * of body text has no design classification and asking for one spends money to
 * be told so.
 */
import { CLASSIFY_PROMPT, CLASSIFY_SCHEMA, selectCodes, taxonomyDigest } from "./design-classify";
import type { ClassifiedCode } from "./design-classify";
import type { AcceptedImageType } from "./logo-vision";
import { askVision } from "./vision.server";

/**
 * Room for the answer.
 *
 * Generous for the same reason as every other call here: on a reasoning model
 * the cap covers the reasoning and the reasoning is spent first, so a budget
 * sized for the answer returns a successful, billed, EMPTY response. Unused
 * ceiling costs nothing — output is billed as written.
 */
const CLASSIFY_TOKENS = 8_000;

/**
 * The manual, assembled once per process rather than per request.
 *
 * It is a constant of the deployment: `design-code-names.ts` is generated and
 * checked in, so rebuilding ~90 KB of string on every upload would be pure
 * waste.
 */
let digest: string | undefined;
const manual = (): string => (digest ??= taxonomyDigest());

export async function classifyDesign(
  image: { data: string; mediaType: AcceptedImageType },
  signal?: AbortSignal | undefined,
): Promise<{ codes: ClassifiedCode[]; attempts: string[] }> {
  const { answer, attempts } = await askVision(
    {
      images: [{ data: image.data, mediaType: image.mediaType }],
      prompt: `${CLASSIFY_PROMPT}${manual()}`,
      schema: CLASSIFY_SCHEMA,
      schemaName: "design_classification",
      maxTokens: CLASSIFY_TOKENS,
    },
    signal,
  );

  // No answer is not an empty classification. The caller falls back to the
  // manual lookup rather than reporting "this mark carries no design codes",
  // which would be a finding prop did not make.
  return { codes: answer ? selectCodes(answer.value) : [], attempts };
}
