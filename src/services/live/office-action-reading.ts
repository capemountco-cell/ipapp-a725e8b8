/**
 * The office action in plain English — the pure half.
 *
 * WHY THIS EXISTS. § What the letter set out quotes USPTO's own structure: the
 * `SUMMARY OF ISSUES:` list, the section headings, the statutes. On the letter
 * it was built against that comes out as a single line — "Disclaimer Required"
 * — which is accurate, citable, and tells a reader almost nothing. The letter
 * says WHAT is required of WHICH WORDING and ON WHAT GROUND, in four
 * paragraphs, and a reader who cannot read four paragraphs of examining-
 * attorney prose is exactly the reader this product is for.
 *
 * AND THE RULE THIS BENDS IS NARROWER THAN IT LOOKED. § Out of scope forbids
 * Bird REACHING a legal conclusion — whether a mark is registrable,
 * enforceable, infringing or worth anything. It does not forbid Bird REPORTING
 * one the register already reached and published. "The examining attorney
 * requires FRUITZ to be disclaimed, on the ground that it merely describes the
 * goods — 15 U.S.C. §1052(e)(1)" is the same kind of statement as "the register
 * records APPLE INC. on this mark": attributed, dated, and checkable against a
 * document. What stays forbidden is the unattributed form — "FRUITZ is
 * descriptive" — which is Bird adopting the conclusion as its own.
 *
 * SO THREE RULES CARRY IT, and they are `PortfolioReading`'s three with the
 * middle one made stricter:
 *
 * 1. **Every point is ATTRIBUTED.** The subject of every sentence is the
 *    examining attorney or the letter, never the reader and never Bird. The
 *    normalizer drops a point whose text does not name one, because an
 *    unattributed sentence about a mark's descriptiveness is precisely the
 *    conclusion this product must not reach.
 * 2. **Every point CITES, and the citation is CHECKED.** A point carries a rule
 *    the letter names, and `normalizeActionReading` verifies it against the
 *    authorities `readActionOutline` extracted from the letter itself — the
 *    same structural guard `selectCodes` applies to design codes and
 *    `selectSubject` to article names. A model cannot cite a statute the letter
 *    did not.
 * 3. **It never advises and never predicts.** What to do about a refusal is a
 *    decision on evidence Bird does not hold, and whether the applicant will
 *    win is not a fact about any record. The prompt forbids both by name and
 *    the test scans every reachable sentence for the vocabulary.
 *
 * AND IT IS ASKED FOR, NEVER AUTOMATIC — the rule § Portfolio reading already
 * sets for the one other metered reading in Bird. Every other panel on a record
 * surface reads a public register and costs nothing; this one spends a metered
 * call, and a record surface that spent one on every open would bill for
 * answers nobody asked for.
 */
import type { ActionOutline } from "./office-action";

/** One thing the letter requires, with the rule it names for it. */
export interface ActionPoint {
  /**
   * What the examining attorney required, in a sentence.
   *
   * ATTRIBUTED BY CONSTRUCTION: the normalizer refuses a sentence that does not
   * name the letter or its author, because "FRUITZ is merely descriptive" and
   * "the examining attorney found FRUITZ merely descriptive" are the same words
   * carrying opposite claims about who decided it.
   */
  text: string;
  /** The rule the letter cites for it, checked against the letter's own list. */
  authority: string;
  /**
   * What the letter states as the way to answer this point, where it states
   * one. USPTO writes these out — "submitting a disclaimer in the following
   * format" — so it is the register's own sentence rather than advice.
   */
  answer?: string | undefined;
}

export interface ActionReading {
  /** One sentence saying what the letter as a whole asked for. */
  headline: string;
  /** What it required, one point per issue. Never empty. */
  points: ActionPoint[];
  /** What this reading could not see. Never empty. */
  limits: string[];
}

export interface ActionReadingOutcome {
  reading?: ActionReading;
  /** One phrase per vendor asked. A position and a status, never a name. */
  attempts: string[];
}

/**
 * What the model is given: the letter, bounded.
 *
 * THE LINES ARE THE EVIDENCE AND THEY ARE PASSED WHOLE. `PortfolioReading`
 * withholds the entity name so a model cannot write about the brand from
 * memory; that guard does not transfer here, because the mark's own wording is
 * the SUBJECT of the requirement — a disclaimer is about specific letters — and
 * stripping it would leave a summary that cannot say what was disclaimed. What
 * replaces it is the instruction that the letter is the only source, plus the
 * citation check, which is structural rather than a matter of the model's
 * cooperation.
 *
 * THE BOILERPLATE IS CUT, and that is not tidiness. Everything from the first
 * `RESPONSE GUIDELINES` heading on is identical on every USPTO letter — how to
 * file, what abandonment means, the petition-to-revive fee. Handed to a model
 * it is most of the token budget and all of it is a general account of the
 * register that § Why this status already carries, authored and cited, one
 * panel up.
 */
export interface ActionDigest {
  /** USPTO's own issue list, as the outline extracted it. */
  issues: string[];
  /** The statutes and manual sections the letter names for those issues. */
  authorities: string[];
  /** The letter's substantive text, boilerplate removed. */
  body: string[];
}

/** Enough of the letter to read, small enough to send. */
export const DIGEST_LIMITS = { lines: 120, lineChars: 400 } as const;

/*
  Where the letter stops being about this mark. The same list
  `readActionOutline` bounds its citations with, for the same reason: what
  follows is true of every letter USPTO has ever sent.
*/
const BOILERPLATE =
  /^(?:response guidelines?|response guidance|how to respond|examining attorney)\b/i;

/**
 * The letter, cut to the part that is about this mark.
 *
 * Pure and total: every field comes from the outline and the lines the document
 * reader produced. Nothing is invented, and a letter whose body did not survive
 * extraction produces an empty body rather than a placeholder one.
 */
export function buildActionDigest(outline: ActionOutline, lines: readonly string[]): ActionDigest {
  const start = lines.findIndex((line) => /^summary of issues\b/i.test(line));
  const from = start < 0 ? 0 : start;

  const body: string[] = [];
  for (let i = from; i < lines.length && body.length < DIGEST_LIMITS.lines; i += 1) {
    const line = (lines[i] ?? "").trim();
    if (!line) continue;
    if (BOILERPLATE.test(line)) break;
    body.push(line.slice(0, DIGEST_LIMITS.lineChars));
  }

  return { issues: outline.issues, authorities: outline.authorities, body };
}

export const ACTION_READING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "points", "limits"],
  properties: {
    headline: {
      type: "string",
      description:
        "One sentence saying what this letter asked for overall, attributed to the examining attorney. 'The examining attorney raised one requirement before this application can proceed.'",
    },
    points: {
      type: "array",
      description: "One entry per issue the letter raised.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "authority"],
        properties: {
          text: {
            type: "string",
            description:
              "What the examining attorney required and on what stated ground, in one or two plain sentences. Must name the examining attorney or the letter as the one requiring it. 'The examining attorney requires the wording FRUITZ to be disclaimed, on the ground that it merely describes an ingredient of the goods.'",
          },
          authority: {
            type: "string",
            description:
              "One rule from the authorities list you were given, copied exactly. Never a rule that is not in that list.",
          },
          answer: {
            type: ["string", "null"],
            description:
              "The way the letter itself states this can be answered, if it states one, quoted or closely followed. Null when the letter states none. Never your own suggestion.",
          },
        },
      },
    },
    limits: {
      type: "array",
      description: "What this reading could not see. Never empty.",
      items: { type: "string" },
    },
  },
} as const;

export const ACTION_READING_PROMPT = `You are restating a US trademark office action for someone who is not a lawyer.

You are given the letter's own issue list, the rules it cites, and its substantive text. That letter is your ONLY source.

Your job is to say what the examining attorney required and on what stated ground, in plain English, so a reader understands their own file without reading four paragraphs of official prose.

Rules you must follow exactly:
- Every point must be ATTRIBUTED. Write "The examining attorney requires…", "The letter states…", "The refusal rests on…". Never write a bare judgement like "the wording is descriptive" — that states as fact something the examining attorney decided, and you are reporting their decision, not making it.
- Never address the reader. Do not write "you must", "you should", "your mark". Write about the applicant and the application.
- Every point must carry one rule copied EXACTLY from the authorities list you were given. Do not cite a rule that is not in that list, and do not invent a section number.
- Do NOT advise. Do not say what the applicant should do, argue, file or accept, and do not say which option is better. "answer" is only for a route the letter itself sets out, in the letter's own terms.
- Do NOT predict. Do not say whether the application will register, whether a refusal will be overcome, or how likely either is.
- Do NOT judge. Do not say whether the mark is registrable, distinctive, enforceable, infringing, confusingly similar or valuable, in your own voice.
- Do not add law, history or context that is not in the letter. If the letter does not say it, it is not in your answer.
- "limits" must always say what this reading could not see — at minimum that it restates one letter, that it is not legal advice, and that the letter itself is the authority.`;

/*
  A point has to say WHO required it. Measured against the shapes a model
  actually returns, the subject is one of a short list of ways of naming the
  Office — and an answer that names none of them is the bare-judgement form
  this module exists to refuse.
*/
const ATTRIBUTED =
  /\b(examining attorney|examiner|the letter|the office action|the office|USPTO|the refusal|the requirement)\b/i;

/** Text that gives advice or predicts an outcome, in either grammatical person. */
const ADVISES =
  /\b(you should|you must|you can|you may want|your mark|your application|we recommend|it is advisable|be sure to|make sure|consider (?:filing|arguing|amending))\b/i;

const PREDICTS =
  /\b(will (?:likely |probably )?(?:register|succeed|fail|be refused|be approved)|is likely to|unlikely to|good chance|strong case|weak case)\b/i;

/**
 * Clamps a model answer into the shape the UI renders, and enforces the three
 * rules above rather than trusting the prompt to have been followed.
 *
 * `authorities` is the letter's OWN list, from `readActionOutline`. A point
 * citing anything else is dropped — the structural half of rule 2, and the
 * same guard `selectCodes` applies to a design code the manual does not hold.
 */
export function normalizeActionReading(
  raw: unknown,
  authorities: readonly string[],
): ActionReading | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as Record<string, unknown>;

  const headline = typeof value["headline"] === "string" ? value["headline"].trim() : "";
  if (!headline || !ATTRIBUTED.test(headline)) return undefined;
  if (ADVISES.test(headline) || PREDICTS.test(headline)) return undefined;

  const allowed = new Set(authorities.map((rule) => rule.replace(/\s+/g, " ").trim()));

  const points: ActionPoint[] = [];
  for (const item of Array.isArray(value["points"]) ? value["points"] : []) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;

    const text = typeof entry["text"] === "string" ? entry["text"].trim() : "";
    const authority =
      typeof entry["authority"] === "string" ? entry["authority"].replace(/\s+/g, " ").trim() : "";

    // Rule 1: an unattributed sentence is Bird reaching the conclusion.
    if (!text || !ATTRIBUTED.test(text)) continue;
    // Rule 3: advice and prediction are dropped rather than softened.
    if (ADVISES.test(text) || PREDICTS.test(text)) continue;
    // Rule 2: the citation has to be one the letter actually made.
    if (!authority || !allowed.has(authority)) continue;

    const answer = typeof entry["answer"] === "string" ? entry["answer"].trim() : "";
    points.push({
      text,
      authority,
      ...(answer && !ADVISES.test(answer) && !PREDICTS.test(answer) ? { answer } : {}),
    });
  }

  /*
    A HEADLINE WITH NO POINTS IS REFUSED, the rule `PortfolioReading` already
    holds: an assertion with nothing behind it is the shape this whole family of
    features exists to avoid. Here it bites harder, because the assertion would
    be about somebody's own application.
  */
  if (points.length === 0) return undefined;

  const limits = (Array.isArray(value["limits"]) ? value["limits"] : [])
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);

  return { headline, points, limits: limits.length > 0 ? limits : [FALLBACK_LIMIT] };
}

/**
 * Used when a model returns no limits of its own.
 *
 * Never an empty list, for the reason `PortfolioReading` gives: the caveat is
 * what keeps a restatement from reading as the letter itself.
 */
export const FALLBACK_LIMIT =
  "This restates one letter and is not legal advice. The office action itself is the authority, and the file may have moved since it issued.";

/** The sentence under every reading, in Bird's own words. */
export const ACTION_READING_DISCLAIMER =
  "Bird reads the office action on this file and restates what the examining attorney required, with the rule the letter cites for each point. It is not legal advice, it says nothing about whether the application will register, and where the letter and this summary differ the letter is what counts.";
