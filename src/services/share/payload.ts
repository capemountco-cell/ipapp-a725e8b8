/**
 * What is handed to `navigator.share`, and why the picture wins.
 *
 * THE SHEET WAS OFFERED ONE THING AND ASKED ABOUT ANOTHER, AND THAT IS THE
 * BUG. `canShare({ files })` was called to decide whether the platform could
 * attach an image, and then `share({ title, text, url, files })` was called —
 * a different object. The question and the answer were about different
 * payloads, so a platform that accepts a file BUT NOT ALONGSIDE A URL passed
 * the test and then silently dropped the attachment. Measured on an iPhone:
 * the sheet opened on the link, with no image in it, from a card that had
 * drawn correctly.
 *
 * THE URL FIELD IS WHAT THE PICTURE WINS AGAINST. A share carrying both asks
 * the sheet to choose, and iOS chooses the link — which is the one outcome
 * this feature exists to avoid, because "is Spots taken?" is answered by the
 * picture and a link is a tap nobody takes in a group thread.
 *
 * NOTHING IS LOST BY DROPPING IT, AND THAT IS NOT A CONSOLATION — IT IS THE
 * REASON THE CARD IS BUILT THE WAY IT IS. The address is printed across the
 * card's footer and encoded in the QR beside it, sized (§ card.ts) so it still
 * scans off a forwarded thumbnail. The link travels INSIDE the image, so the
 * `url` field is a second copy of something already there, and it was costing
 * the first copy.
 *
 * PURE, so the rule can be asserted without a share sheet — the platform's
 * answer comes in as an argument rather than being read from `navigator`.
 */

/** The subset of `ShareData` prop ever sends. */
export interface SharePayload {
  title: string;
  url?: string;
  files?: File[];
}

export function sharePayload({
  label,
  url,
  file,
  canShareFiles,
}: {
  /** The accessible name, which is also the sheet's title. */
  label: string;
  /** The short link. Used when there is no picture to send instead. */
  url: string;
  /** The card, where one was drawn. */
  file?: File | undefined;
  /**
   * What the platform said about THIS file — `navigator.canShare({ files })`.
   *
   * Passed in rather than read here so the decision is testable, and so the
   * caller is forced to ask about the same object it is about to share.
   */
  canShareFiles: boolean;
}): SharePayload {
  if (file && canShareFiles) return { title: label, files: [file] };
  return { title: label, url };
}
