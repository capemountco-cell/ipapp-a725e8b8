/**
 * Which name an article is about. Pure — the prompt, the schema, the guard.
 *
 * `article-intent.ts` extracts the candidate names from the URL deterministically
 * and refuses to choose between them, because the two obvious deterministic
 * rules disagree on the case this was built for: most-repeated picks `fizz` from
 * `social-media-startup-fizz-sues-instacart-and-partiful-…`, which is right, and
 * first-non-stopword picks `social`, which is not. Ranking a headline's subject
 * is a semantic judgement, and that is what a model is for.
 *
 * THE MODEL CHOOSES FROM THE CANDIDATES AND CANNOT INVENT ONE. `selectSubject`
 * validates every answer back against the list prop extracted, so a name that
 * was never in the address cannot reach a register search however confidently it
 * was produced. Structurally the same guard as `selectCodes` in
 * `design-classify.ts`: the prompt asks, the validator enforces. It is what
 * makes a model acceptable here at all — the alternative, a model handed a URL
 * and asked to name a company, would answer from what it remembers about the
 * story rather than from what the reader actually pasted.
 *
 * IT RANKS, IT DOES NOT DECIDE. The answer leads and the rest stay on screen as
 * chips, so the reading is correctable — the standing rule for this box. A model
 * that silently picked one term would make the same URL classify differently on
 * different days with nothing on screen admitting it.
 *
 * IT IS ALSO OPTIONAL. With no vendor configured, or a vendor that declines, the
 * screen falls back to the deterministic candidates with the repeated ones
 * first. Degraded and visibly so, rather than nothing.
 *
 * THE URL IS NEVER FETCHED. The model sees the address and prop's own extracted
 * candidates, and no page content. Retrieving the article would be scraping,
 * which § Out of scope forbids — so nothing here can claim to know what the
 * piece says, only what its address spells.
 */

/**
 * A ranking with what the ranking itself could and could not do.
 *
 * Lives here rather than beside the request because `server-only.test.ts`
 * rejects even an `import type` reaching into a `.server` file, and the
 * boundary is worth more than the convenience — same move `LandscapeResult`
 * already had to make.
 */
export interface ArticleSubjectOutcome {
  ranking: ArticleSubject | undefined;
  /** True when the ranking is prop's own, because no vendor answered. */
  degraded: boolean;
  /** One phrase per vendor tried, for a screen that has to say why. */
  attempts: string[];
}

export interface ArticleSubject {
  /** The candidate ranked first. Always one prop extracted. */
  subject: string;
  /** The rest, best first. Also all from the extracted set. */
  alternates: string[];
  /** The one-line reason, shown so the ranking can be argued with. */
  note?: string | undefined;
}

/*
  THERE IS NO `model` FIELD, AND ITS ABSENCE IS THE GUARD.

  This type carried one, set from whichever vendor answered, and the panel
  printed it: "Ordered by gpt-5-nano, from the words in the address only." That
  is § vendor anonymity broken — prop never names what it is built on where a
  reader can see — and it slipped past `vendor-anonymity.test.ts` because the
  name was DATA at runtime rather than a literal in the source the guard scans.

  § Reading an uploaded logo already learned this once and wrote it down: "The
  boundary is STRUCTURAL, not editorial. `SourceStatus` has no field for a
  vendor label, so no screen can print one and reintroducing it means adding a
  field back." This type was written later and did not inherit the lesson. It
  does now: no field, so no screen.
*/

export const SUBJECT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    ranked: {
      type: "array",
      description:
        "The supplied candidate words, most likely to least likely to be the company or brand the article is about. Use the words exactly as supplied.",
      items: { type: "string" },
    },
    note: {
      type: "string",
      description:
        "One short sentence on why the first one leads. Reference only the words in the address.",
    },
  },
  required: ["ranked"],
} as const;

export const SUBJECT_PROMPT = `You are given the ADDRESS of a news article and a list of candidate words taken from that address. You cannot see the article.

Rank the candidates by how likely each is to be the name of a COMPANY, BRAND or PRODUCT the article is about.

Rules:
- Return ONLY words from the supplied candidate list, spelled exactly as supplied. Never add a name that is not in the list, however confident you are about the story.
- The publisher is listed last and is usually NOT the subject — an article on a publication's site is normally about somebody else. Rank it first only if the address suggests the piece is about the publication itself.
- Prefer a word that reads as a proper name over a word that describes a category.
- A word repeated in the address is more likely to be the subject.
- If several companies are genuinely named, rank them all — a dispute between two brands has two subjects and the reader picks.
- Do not use anything you may remember about this story. Rank what the address spells.`;

/**
 * The model's ranking, filtered to what prop actually extracted.
 *
 * Anything not in `candidates` is dropped rather than corrected: a name prop
 * cannot point at in the address is a name it cannot show the evidence for.
 * Candidates the model omitted are appended in prop's own order, so the list on
 * screen is always complete — a ranking is allowed to reorder the options and
 * never to remove one.
 */
export function selectSubject(
  value: unknown,
  candidates: readonly string[],
): ArticleSubject | undefined {
  if (candidates.length === 0) return undefined;

  const allowed = new Map(candidates.map((word) => [word.toLowerCase(), word]));
  const answer = value as { ranked?: unknown; note?: unknown } | null | undefined;
  const ranked = Array.isArray(answer?.ranked) ? answer.ranked : [];

  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const entry of ranked) {
    if (typeof entry !== "string") continue;
    const match = allowed.get(entry.trim().toLowerCase());
    if (!match || seen.has(match)) continue;
    seen.add(match);
    ordered.push(match);
  }
  for (const word of candidates) {
    if (!seen.has(word)) ordered.push(word);
  }

  const [subject, ...alternates] = ordered;
  if (!subject) return undefined;

  const note = typeof answer?.note === "string" ? answer.note.trim() : "";
  return {
    subject,
    alternates,
    note: note || undefined,
  };
}

/**
 * The ranking prop uses when no model answered.
 *
 * Repetition first, then the address's own order. Repetition is the one signal
 * in a headline that is evidence rather than a guess about grammar — the word
 * appears twice because the piece is about it — and on the case this was built
 * for it happens to be right. It is the FALLBACK and not the rule precisely
 * because "happens to be right here" is not a rule.
 */
export function fallbackSubject(
  candidates: readonly string[],
  repeated: readonly string[],
): ArticleSubject | undefined {
  const ordered = [...repeated, ...candidates.filter((word) => !repeated.includes(word))];
  const [subject, ...alternates] = ordered;
  return subject ? { subject, alternates } : undefined;
}
