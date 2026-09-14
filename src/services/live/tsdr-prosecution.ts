/**
 * What the file says was asked, and what a reply to it had to do.
 *
 * PROP TOLD A READER NOBODY REPLIED, AND SOMEBODY HAD. Mark "V", serial
 * 88867949, reads "Abandoned — Failure to Respond" and the explanation panel
 * duly said the period ran out with nothing on file. USPTO's own file says
 * this:
 *
 *   05 May 2020  NON-FINAL ACTION E-MAILED
 *   26 Oct 2020  TEAS RESPONSE TO OFFICE ACTION RECEIVED
 *   16 Feb 2021  FINAL REFUSAL E-MAILED
 *   30 Aug 2021  ABANDONMENT - FAILURE TO RESPOND OR LATE RESPONSE
 *
 * They answered the first action. What went unanswered was the FINAL refusal —
 * and a final refusal is answered by a request for reconsideration or an appeal
 * to the Board, not by an ordinary response, so even the route Bird offered was
 * the wrong one. A status code says a period ran out. It cannot say which one,
 * and Bird was filling that in.
 *
 * So the history is retrieved. Four rules hold this in the same place every
 * other source in Bird sits.
 *
 * 1. **IT IS THE REGISTER'S OWN RECORD, RETRIEVED BY SERIAL.** § Deferred
 *    integrations forbids scraping, and the reason it gives is the one that
 *    decides this: lifting claims, parties or conclusions out of somebody's
 *    prose. Nothing here reads prose. It reads a three-column table of dates
 *    and USPTO's own controlled event vocabulary out of USPTO's own status
 *    view for a serial Bird already displays and already cites — the same
 *    bargain § What an article cites strikes, and against the authority rather
 *    than against a third party. The page is fetched, parsed and dropped.
 * 2. **THE DOCUMENTS THEMSELVES ARE NAMED, NEVER READ.** The file holds the
 *    office action as a document, and what it SAYS is the examining attorney's
 *    reasoning about this mark. Summarising that is a legal conclusion on
 *    evidence Bird would be paraphrasing, which § Out of scope forbids. What
 *    Bird states is that the document exists, when it issued, and what a reply
 *    to an action of that kind has to do — which is a rule, not a reading.
 * 3. **THREE ROWS ARE ONE EVENT.** USPTO records an office action as WRITTEN,
 *    then E-MAILED, then NOTIFICATION ... E-MAILED, on one date. Printing all
 *    three would be the profile header's duplicate-name defect with a register
 *    supplying the repetition. One milestone per thing that happened.
 * 4. **WHAT IS DROPPED IS COUNTED.** A long-lived registration carries forty
 *    entries and thirty of them are attorney address changes. The panel shows
 *    the milestones and SAYS how many administrative entries it left out —
 *    the rule `matchTerm`'s excluded near-misses already follow.
 *
 * Pure: the parsing, the vocabulary and the reply rules. The one request lives
 * in `tsdr-prosecution.server.ts`. The single import is `addMonths`, because a
 * reply period runs in calendar months exactly as a revival window does and a
 * second copy of that clamp is a second chance to roll 31 January into March.
 */
import { addMonths } from "@/services/status-explanation";

/** One row of USPTO's prosecution history, exactly as published. */
export interface ProsecutionEvent {
  /** ISO date. */
  at: string;
  /** USPTO's own event wording, verbatim. */
  description: string;
  /** Board or opposition proceeding number, where the row carries one. */
  proceedingNumber?: string | undefined;
}

/**
 * What a milestone IS, in the terms a reader is asking about.
 *
 * Deliberately small. Every kind here is one Bird can say something true and
 * useful about; everything else is administrative and is counted rather than
 * classified, because a vocabulary that grows to cover the whole register
 * stops being a vocabulary.
 */
export type MilestoneKind =
  | "filed"
  | "office-action"
  | "final-refusal"
  | "priority-action"
  | "suspended"
  | "response"
  | "examiners-amendment"
  | "approved"
  | "published"
  | "opposed"
  | "opposition-extension"
  | "allowed"
  | "statement-of-use"
  | "registered"
  | "maintenance"
  | "abandoned"
  | "cancelled"
  | "expired"
  | "petition";

export interface Milestone {
  at: string;
  kind: MilestoneKind;
  /** USPTO's own wording for the row this was recognised from. */
  description: string;
  proceedingNumber?: string | undefined;
}

/**
 * USPTO's event vocabulary, matched in order.
 *
 * Substrings of the register's own published wording, not a paraphrase of it —
 * the discipline `tm-status-codes.ts` applies to the status labels. Order
 * matters twice over: `FINAL REFUSAL` has to beat `REFUSAL`, and the
 * notification rows have to be recognised so they can be dropped rather than
 * falling through to a second copy of the event they announce.
 */
const IGNORED = [
  // The announcement of an event is not a second event.
  "NOTIFICATION OF",
  "COURTESY REMINDER",
  "E-MAIL NOTIFICATION",
  "OFFICIAL GAZETTE PUBLICATION CONFIRMATION",
  // Everything below is the Office's own housekeeping.
  "ASSIGNED TO EXAMINER",
  "ASSIGNED TO LIE",
  "APPLICATION FILING RECEIPT",
  "OFFICE SUPPLIED DATA ENTERED",
  "DESIGN SEARCH CODE",
  "ATTORNEY/DOM.REP",
  "REVOKE/APP/CHANGE ADDR",
  "CHANGE OF CORRESPONDENCE",
  "WITHDRAWAL OF ATTORNEY",
  "CORRESPONDENCE RECEIVED IN LAW OFFICE",
  "TEAS/EMAIL CORRESPONDENCE ENTERED",
  "AUTOMATIC UPDATE OF ASSIGNMENT",
  "APPLICANT/CORRESPONDENCE CHANGES",
  "CASE ASSIGNED TO",
  "MAIL PROCESS COMPLETE",
];

const VOCABULARY: Array<{ match: string; kind: MilestoneKind }> = [
  { match: "NEW APPLICATION ENTERED", kind: "filed" },

  // Refusals and requirements. FINAL first — see the ordering note above.
  { match: "FINAL REFUSAL", kind: "final-refusal" },
  { match: "NON-FINAL ACTION", kind: "office-action" },
  { match: "NON-PUBLICATION ACTION", kind: "office-action" },
  { match: "PRIORITY ACTION", kind: "priority-action" },
  { match: "SUSPENSION LETTER", kind: "suspended" },
  { match: "LETTER OF SUSPENSION", kind: "suspended" },
  { match: "EXAMINERS AMENDMENT", kind: "examiners-amendment" },
  { match: "EXAMINER'S AMENDMENT", kind: "examiners-amendment" },
  { match: "POST REGISTRATION ACTION", kind: "office-action" },

  /*
   * WHAT THE APPLICANT FILED BACK — AND IT HAS TO BEAT THE CATCH-ALL BELOW.
   * The register writes a response as "TEAS RESPONSE TO OFFICE ACTION
   * RECEIVED", so a bare `OFFICE ACTION` rule placed first swallows it and
   * files the applicant's own reply as another letter from the examiner. That
   * turns the one fact this module exists to establish — that somebody DID
   * reply — into its opposite.
   */
  { match: "RESPONSE TO OFFICE ACTION", kind: "response" },
  { match: "RESPONSE AFTER NON-FINAL ACTION", kind: "response" },
  { match: "REQUEST FOR RECONSIDERATION", kind: "response" },
  { match: "PETITION TO REVIVE", kind: "petition" },
  { match: "PETITION TO DIRECTOR", kind: "petition" },

  // The catch-all, last, so every rule above wins against it.
  { match: "OFFICE ACTION", kind: "office-action" },

  // Publication and opposition.
  { match: "APPROVED FOR PUB", kind: "approved" },
  { match: "PUBLISHED FOR OPPOSITION", kind: "published" },
  { match: "EXTENSION OF TIME TO OPPOSE", kind: "opposition-extension" },
  { match: "OPPOSITION", kind: "opposed" },

  // Intent to use.
  { match: "NOA E-MAILED", kind: "allowed" },
  { match: "NOTICE OF ALLOWANCE", kind: "allowed" },
  { match: "STATEMENT OF USE", kind: "statement-of-use" },
  { match: "EXTENSION OF TIME TO FILE", kind: "statement-of-use" },

  // Endings and upkeep.
  { match: "REGISTERED-PRINCIPAL REGISTER", kind: "registered" },
  { match: "REGISTERED-SUPPLEMENTAL", kind: "registered" },
  { match: "ABANDONMENT", kind: "abandoned" },
  { match: "CANCELLED", kind: "cancelled" },
  { match: "EXPIRED", kind: "expired" },
  { match: "SECTION 8", kind: "maintenance" },
  { match: "SECTION 9", kind: "maintenance" },
  { match: "REGISTERED AND RENEWED", kind: "maintenance" },
];

/** `Aug. 30, 2021` → `2021-08-30`. Absent rather than invented. */
const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

/*
  THE MONTH MAY BE SPELLED IN FULL, because the register spells it both ways.
  The status view's table writes `Jun. 17, 2026` and the office action's own
  letterhead writes `June 17, 2026` — so a rule that took exactly three letters
  read one and silently returned nothing for the other. Widened here rather
  than copied: invariant 5, and a second date parser is how the two would come
  to disagree about what the same day is.
*/
export function toIsoDate(value: string): string | undefined {
  const parts = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),\s*(\d{4})$/.exec(value.trim());
  if (!parts) return undefined;
  const month = MONTHS[(parts[1] ?? "").slice(0, 3).toLowerCase()];
  if (!month) return undefined;
  return `${parts[3]}-${month}-${(parts[2] ?? "").padStart(2, "0")}`;
}

/**
 * The prosecution-history table, out of TSDR's status view.
 *
 * DELIBERATELY CRUDE, for the reason § What an article cites gives for its own
 * stripper: nothing downstream reads a sentence. The consumers are a date
 * pattern and a list of the register's own event words, so tag soup and broken
 * nesting cost nothing, and a real parser would be a dependency bought to
 * raise a bar that is already high enough.
 */
export function parseProsecutionHistory(page: string): ProsecutionEvent[] {
  const start = page.indexOf("Prosecution History");
  if (start < 0) return [];
  const end = page.indexOf("</table>", start);
  const table = page.slice(start, end < 0 ? undefined : end);

  const events: ProsecutionEvent[] = [];
  for (const row of table.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
    const cells = (row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) ?? []).map((cell) =>
      decodeEntities(cell.replace(/<[^>]+>/g, "")).trim(),
    );
    const at = toIsoDate(cells[0] ?? "");
    const description = (cells[1] ?? "").replace(/\s+/g, " ").trim();
    if (!at || !description) continue;
    events.push({
      at,
      description,
      proceedingNumber: (cells[2] ?? "").trim() || undefined,
    });
  }
  // USPTO prints newest first. Everything else in Bird reads oldest first.
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

/*
  EXPORTED, AND IT TAKES THE NUMERIC FORMS NOW. The office action USPTO serves
  for an older filing is HTML rather than a PDF, and it is composed out of Word
  — so it is full of `&#8217;` and `&#8212;` where this table had only the five
  named entities a status table ever carries. A second decoder living beside
  this one is the defect this codebase has paid for in two logo runners and two
  PIN pads, so it is widened here and shared rather than copied.
*/
export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&(?:rsquo|lsquo);/g, "’")
    .replace(/&(?:rdquo|ldquo);/g, "”")
    .replace(/&(?:mdash|ndash);/g, "—")
    .replace(/&sect;/g, "§");
}

export interface ProsecutionCourse {
  milestones: Milestone[];
  /** Rows recognised as the Office's own housekeeping, counted rather than shown. */
  administrative: number;
  /** Rows Bird's vocabulary does not name. Counted, never guessed at. */
  unclassified: number;
}

/**
 * Events to milestones: one per thing that happened, with the rest counted.
 *
 * Collapsing is on the PAIR of date and kind, which is what makes the three
 * rows of one office action into one milestone without needing a rule about
 * which of the three is the real one. Two office actions on one day would
 * collapse too, and the register does not issue two.
 */
export function readProsecution(events: ProsecutionEvent[]): ProsecutionCourse {
  const seen = new Map<string, Milestone>();
  let administrative = 0;
  let unclassified = 0;

  for (const event of events) {
    const text = event.description.toUpperCase();

    if (IGNORED.some((phrase) => text.includes(phrase))) {
      administrative += 1;
      continue;
    }

    const entry = VOCABULARY.find((rule) => text.includes(rule.match));
    if (!entry) {
      unclassified += 1;
      continue;
    }

    const key = `${event.at}|${entry.kind}`;
    if (seen.has(key)) continue;
    seen.set(key, {
      at: event.at,
      kind: entry.kind,
      description: event.description,
      proceedingNumber: event.proceedingNumber,
    });
  }

  return {
    milestones: [...seen.values()].sort((a, b) => a.at.localeCompare(b.at)),
    administrative,
    unclassified,
  };
}

/**
 * THREE OUTCOMES, AND TWO OF THEM ARE NOT "NOTHING HAPPENED".
 *
 * `absent` is the register ANSWERING with a page that carries no history — a
 * serial too new to have one, or one it does not hold. `unavailable` is the
 * request not completing. Printing the second as the first is § Live sources
 * rule 6 broken where it does the most damage, because the reader is looking
 * at a panel that has just told them their mark was abandoned, and "nothing
 * was asked of you" would be a fact Bird invented out of a timeout.
 *
 * The type lives HERE rather than beside the request, because a component has
 * to name it and `scripts/server-only.test.ts` rejects every static path into
 * a `.server` module — an `import type` included.
 */
export type ProsecutionResult =
  | ({ outcome: "found" } & ProsecutionCourse & {
        /**
         * Whether the application is a §66(a), read off the same page.
         *
         * It rides on the RESULT rather than being looked up again, because the
         * reply period turns on it and the only page that states it is the one
         * this request already has in hand. `undefined` is "the page did not
         * say" — never "no", which would print a three-month deadline on a
         * Madrid application that has six.
         */
        madridBasis?: boolean | undefined;
      })
  | { outcome: "absent" }
  | { outcome: "unavailable" };

/* ---------- what a reply had to do ---------- */

export interface ReplyRule {
  /** What the Office asked for, in the terms its own rules use. */
  asked: string;
  /** What a reply to an action of this kind consists of. */
  reply: string;
  authority: string;
}

/**
 * WHAT A REPLY OF THIS KIND HAS TO DO — never what this applicant should have
 * argued.
 *
 * The difference is the whole of § Out of scope. "A response to a final refusal
 * is a request for reconsideration, an appeal to the Board, or both" is a rule
 * anybody can check. "They should have argued the marks are dissimilar" is a
 * legal opinion about a file Bird has not read, and it would be wrong exactly
 * when it mattered.
 */
export const REPLY_RULES: Partial<Record<MilestoneKind, ReplyRule>> = {
  "office-action": {
    asked:
      "An office action is the examining attorney's letter. It raises a refusal, a requirement, or both — a refusal is a ground the mark cannot register on as filed, a requirement is something the application has to supply or correct.",
    reply:
      "A complete response addresses every point the action raised. That can mean arguing against a refusal, amending the application, supplying what was asked for, or any combination — but a response that leaves a point untouched is incomplete, and the application goes abandoned as to that point.",
    authority: "37 CFR 2.62, TMEP 711, 718.03",
  },
  "priority-action": {
    asked:
      "A priority action is an office action issued after the examining attorney has already discussed the issues with the applicant. It raises the same kinds of refusal and requirement, in writing.",
    reply:
      "The same complete response an ordinary office action needs, addressing every point raised. Responding promptly is what the priority in the name refers to — it moves the file back up the queue rather than shortening the period.",
    authority: "TMEP 708",
  },
  "final-refusal": {
    asked:
      "A final refusal is the examining attorney maintaining a refusal or requirement after the applicant has already responded once. It closes ordinary back-and-forth on that point.",
    reply:
      "The options narrow here. A final refusal is answered by a request for reconsideration, by an appeal to the Trademark Trial and Appeal Board, or by both — filed within the response period. An ordinary response is no longer enough on its own, because a request for reconsideration does not by itself extend the time to appeal.",
    authority: "37 CFR 2.63(b), 2.141, 15 U.S.C. §1070",
  },
  suspended: {
    asked:
      "A letter of suspension holds the file while something outside it resolves — commonly an earlier-filed application that would bar this one if it registers, or a foreign registration the application relies on and which has not issued.",
    reply:
      "Nothing is required. Suspension stops the response clock, and USPTO reviews a suspended file periodically until the thing it is waiting on resolves.",
    authority: "TMEP 716",
  },
  "examiners-amendment": {
    asked:
      "An examiner's amendment is a change the examining attorney made to the application with the applicant's agreement, rather than an action asking for one.",
    reply:
      "Nothing is required. It is confirmation of a change already agreed, and the file moves on unless the applicant objects to what was recorded.",
    authority: "TMEP 707",
  },
  allowed: {
    asked:
      "A Notice of Allowance is not a refusal. It is the Office saying examination and publication are over and the only thing left is proof of use.",
    reply:
      "A Statement of Use, with a specimen showing the mark in use in commerce, or a request for a further six months. Extensions run in six-month blocks to a limit of three years from the notice.",
    authority: "37 CFR 2.88, 2.89",
  },
};

/**
 * The action the file was waiting on, when it was waiting on one.
 *
 * This is the whole question a reader asks of an abandoned mark, and the status
 * code cannot answer it: `602` says a period ran out and not which one.
 *
 * AND THE FIRST VERSION ANSWERED IT ON MARKS THAT REGISTERED. It walked back
 * from the end of the list for the last office action, so serial 75975473 —
 * examined in 1994, published in 1995, registered in 1996 and cancelled in
 * 2020 for a missed maintenance filing — was reported as having left a 1994
 * office action unanswered. Every fact in that sentence was retrieved and the
 * sentence was false, on a mark whose own timeline sat directly beneath it.
 *
 * So an action counts as outstanding only when NOTHING ON THE FILE MOVED PAST
 * IT. A response, an examiner's amendment, approval, publication, allowance, a
 * statement of use, a registration or a maintenance filing all mean it was
 * dealt with, whatever the file went on to do afterwards. An ending is not
 * progress: an abandonment or a cancellation after an action is exactly the
 * shape being looked for.
 */
const ASKING = new Set<MilestoneKind>([
  "office-action",
  "final-refusal",
  "priority-action",
  "allowed",
]);

const PROGRESS = new Set<MilestoneKind>([
  "response",
  "examiners-amendment",
  "approved",
  "published",
  "allowed",
  "statement-of-use",
  "registered",
  "maintenance",
  "petition",
]);

export function unansweredAction(course: ProsecutionCourse): Milestone | undefined {
  const last = [...course.milestones].reverse().find((m) => ASKING.has(m.kind));
  if (!last) return undefined;

  const after = course.milestones.slice(course.milestones.indexOf(last) + 1);
  return after.some((m) => PROGRESS.has(m.kind)) ? undefined : last;
}

/* ---------- the action itself ---------- */

/**
 * §66(a) OR NOT, BECAUSE THE REPLY PERIOD TURNS ON IT AND ON NOTHING ELSE
 * BIRD HOLDS.
 *
 * The Trademark Modernization Act cut the response period from six months to
 * three for office actions issued on or after 3 December 2022 — and left
 * §66(a) applications, the Madrid-based ones, on six with no extension
 * available. So the same letter on the same day sets two different deadlines
 * depending on a field that is not on the record Bird otherwise reads.
 *
 * It IS on the status view, as a labelled Yes/No, on the very page this module
 * already parses. `undefined` when the page does not say so — and the summary
 * then prints no date at all rather than picking one, because a deadline
 * computed off the wrong branch is the confident wrong answer this codebase
 * keeps paying for.
 */
export function parseMadridBasis(page: string): boolean | undefined {
  const text = decodeEntities(page.replace(/<[^>]+>/g, "\n"));
  const found = /Filed\s*66A\s*:?\s*\n+\s*(Yes|No)\b/i.exec(text);
  if (!found) return undefined;
  return (found[1] ?? "").toLowerCase() === "yes";
}

/** Plain names for the kinds that ask something of an applicant. */
const ACTION_LABEL: Partial<Record<MilestoneKind, string>> = {
  "office-action": "Non-final office action",
  "final-refusal": "Final refusal",
  "priority-action": "Priority action",
  suspended: "Letter of suspension",
  "examiners-amendment": "Examiner's amendment",
  allowed: "Notice of allowance",
};

/** The day the Trademark Modernization Act's three-month period took effect. */
const TMA_START = "2022-12-03";

export interface ReplyPeriod {
  months: number;
  /** The day the period closes, in calendar months from the issue date. */
  closesOn: string;
  /** A single extension the register publishes for this period, where one exists. */
  extensionMonths?: number | undefined;
  authority: string;
}

/**
 * How long the register gave, measured from the action's own date.
 *
 * AUTHORED AND CITED, NEVER GENERATED, and branched on two facts the register
 * publishes rather than on one rule remembered as current: the date the action
 * issued, and whether the application is a §66(a). A period stated without
 * that branch is right on most records and silently a hundred days out on the
 * rest.
 *
 * Only the kinds that actually START a clock get one. A letter of suspension
 * stops the clock and an examiner's amendment asks for nothing, so neither
 * gets a deadline invented for it.
 */
export function replyPeriod(
  kind: MilestoneKind,
  issuedAt: string,
  madridBasis: boolean | undefined,
): ReplyPeriod | undefined {
  if (kind !== "office-action" && kind !== "final-refusal" && kind !== "priority-action") {
    return undefined;
  }

  // Before the Act, every application had six months and no extension.
  if (issuedAt < TMA_START) {
    const closesOn = addMonths(issuedAt, 6);
    return closesOn
      ? { months: 6, closesOn, authority: "37 CFR 2.62(a) (before 3 December 2022)" }
      : undefined;
  }

  if (madridBasis === undefined) return undefined;

  const months = madridBasis ? 6 : 3;
  const closesOn = addMonths(issuedAt, months);
  if (!closesOn) return undefined;

  return madridBasis
    ? { months, closesOn, authority: "37 CFR 2.62(a)(1), 15 U.S.C. §1062(b)(4)" }
    : { months, closesOn, extensionMonths: 3, authority: "37 CFR 2.62(a)(2), 2.62(a)(3)" };
}

/** Whole days from one ISO date to another. Both are dates, so no clock is read. */
export function daysBetween(from: string, to: string): number | undefined {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return undefined;
  return Math.round((b - a) / 86_400_000);
}

export interface ActionSummary {
  /** The action itself, as the register recorded it. */
  action: Milestone;
  /** Its kind in plain words — "Non-final office action", not "office-action". */
  label: string;
  /** What an action of this kind is, and what a reply to it has to do. */
  rule: ReplyRule;
  /** The period the register set, where the rule turns on facts Bird holds. */
  period?: ReplyPeriod | undefined;
  /** What the register recognises as the answer, when one is on the file. */
  answer?: Milestone | undefined;
  /** Days between the answer and the close of the period. Negative is late. */
  spareDays?: number | undefined;
  /**
   * Whether an action of this kind asks for a reply at all.
   *
   * A letter of suspension STOPS the clock and an examiner's amendment records
   * a change already agreed, so neither is waiting on anything — and a chip
   * reading "Not answered" over one of those would report a default nobody is
   * in. The judgement lives here rather than in the component, so one module
   * decides what the register asked of anybody.
   */
  expectsReply: boolean;
}

/**
 * THE OFFICIAL ACTION, SUMMARISED — which is the question the dated list raises
 * and could not answer.
 *
 * A row reading "an office action" on 17 June is a date and a category. What a
 * reader wants from it is what the Office put to the applicant, how long they
 * had, and whether anybody used it — and every one of those is on the register
 * or in its published procedure.
 *
 * WHAT IT NEVER DOES IS READ THE LETTER. The document is the examining
 * attorney's reasoning about this mark; paraphrasing it is a legal conclusion
 * on evidence Bird does not hold, which § Out of scope forbids, and the
 * document sits behind a credential in any case. The summary is of the ACTION,
 * never of its argument.
 *
 * AND IT RUNS ON AN ANSWERED ACTION TOO, WHICH IS THE WHOLE CORRECTION.
 * `unansweredAction` deliberately returns nothing once the file moved past the
 * action, so the panel's one piece of substance rendered only on files that
 * had stalled — an application proceeding normally got a bare list of dates
 * and no account of the letter sitting in the middle of it.
 */
export function summariseAction(
  course: ProsecutionCourse,
  madridBasis: boolean | undefined,
): ActionSummary | undefined {
  const action = [...course.milestones].reverse().find((m) => ASKING.has(m.kind));
  if (!action) return undefined;

  const rule = REPLY_RULES[action.kind];
  const label = ACTION_LABEL[action.kind];
  if (!rule || !label) return undefined;

  const after = course.milestones.slice(course.milestones.indexOf(action) + 1);
  const answer = after.find((m) => m.kind === "response" || m.kind === "petition");
  const period = replyPeriod(action.kind, action.at, madridBasis);

  return {
    action,
    label,
    rule,
    period,
    answer,
    spareDays: answer && period ? daysBetween(answer.at, period.closesOn) : undefined,
    expectsReply:
      action.kind === "office-action" ||
      action.kind === "final-refusal" ||
      action.kind === "priority-action",
  };
}
