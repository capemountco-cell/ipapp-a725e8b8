/**
 * What a dated milestone MEANS, in one line.
 *
 * EVERY NON-FILING EVENT CARRIED THE SAME SENTENCE, AND IT WAS ABOUT PROP.
 * `canonicalize.ts` wrote `Status change recorded by ${record.register}.` for
 * every one of them, so a status history read:
 *
 *     3 Jun 2025   Published for Opposition
 *                  Status change recorded by uspto-tsdr.
 *     27 Mar 2026  USPTO status 653 — suspension
 *                  Status change recorded by uspto-tsdr.
 *
 * Two failures in one line. It is IDENTICAL every time, so the second one
 * teaches a reader nothing and the tenth is furniture — the timeline states
 * dates and vocabulary and explains none of it. And what it does say names the
 * register id Bird retrieved from, which is a fact about the retrieval rather
 * than about somebody's mark: § What a reader is never told, in the one place
 * a reader is looking hardest.
 *
 * AUTHORED AND CITED, NEVER GENERATED — the discipline `status-explanation.ts`
 * already applies one panel down. A model asked "what does publication for
 * opposition mean?" writes a fluent paragraph, and a deadline it invents is
 * indistinguishable from one the statute sets until somebody misses it. Each
 * line below is written against a rule and names it.
 *
 * IT DESCRIBES PROCEDURE AND NEVER ADVISES. "The applicant must answer within
 * 40 days" is 37 CFR 2.106. "You should answer" is legal advice on evidence
 * Bird does not hold, and § Out of scope forbids it.
 *
 * KEYED ON THE REGISTER'S OWN CODE, which is what its own procedure is keyed
 * on — `SourceRecord.nativeStatusCode`, invariant 6. A code with no entry falls
 * back to the WORDING, and a record with neither falls back to a line that says
 * only what is certain: the register recorded a change on this date.
 *
 * AND EVERY CODE HERE IS ONE `tm-status-codes.ts` ALREADY DEFINES, which is not
 * tidiness — the first draft of this file was authored from memory and got 681
 * and 686 the wrong way round, so a mark PUBLISHED FOR OPPOSITION was summarised
 * as somebody having asked for more time to oppose it. Confidently wrong, on the
 * one milestone a reader most needs, and invisible without checking it against
 * the table sitting one directory over. `milestone-summary.test.ts` asserts every
 * key exists there, so a code this file invents fails rather than ships.
 */

/** One authored line, and the rule it was written against. */
interface MilestoneNote {
  summary: string;
  /** The rule a reader can check this against. Printed after the sentence. */
  cite?: string | undefined;
}

/**
 * USPTO trademark status codes, matched exactly.
 *
 * Deliberately a small set: every entry here is one Bird can say something
 * true and useful about. A vocabulary that grows to cover the whole register
 * stops being a vocabulary, and a wrong line here is worse than none.
 */
/** Exported so the test can assert every key against the status table. */
export const CODES: Record<string, MilestoneNote> = {
  "641": {
    summary:
      "The examining attorney raised a refusal or a requirement. A reply is due within three months, extendable once by three more on request and fee.",
    cite: "37 CFR 2.62",
  },
  "654": {
    summary:
      "Examination is paused and was checked again without resuming — usually behind an earlier-filed application or a foreign registration that has not yet issued.",
    cite: "TMEP 716",
  },
  "680": {
    summary:
      "The examining attorney raised no further refusal and sent the mark forward to be published.",
  },
  "686": {
    summary:
      "The mark was published in the Official Gazette. Anyone who believes they would be damaged by the registration may oppose it, or ask the Board for more time to decide, within 30 days of that date.",
    cite: "37 CFR 2.101",
  },
  "700": {
    summary:
      "The mark is on the Principal Register. A declaration of continued use falls due between the fifth and sixth year after this date.",
    cite: "15 U.S.C. 1058",
  },
  "701": {
    summary:
      "The declaration of continued use was accepted, so the registration stands. The next filing falls due with the ten-year renewal.",
    cite: "15 U.S.C. 1058",
  },
  "602": {
    summary:
      "The response period ran out with nothing on file, so the application went abandoned. It is not a decision that the mark was unregistrable.",
    cite: "37 CFR 2.65(a)",
  },
  "606": {
    summary:
      "No statement that the mark is in use was filed before the allowance period ran out, so the application went abandoned.",
    cite: "15 U.S.C. 1051(d)",
  },
  "710": {
    summary:
      "The registration was cancelled because the required declaration of continued use was not filed. The mark itself was never adjudicated.",
    cite: "15 U.S.C. 1058",
  },
  "711": {
    summary:
      "The registration was cancelled under section 7(d). The mark itself was not adjudicated.",
    cite: "15 U.S.C. 1057(d)",
  },
};

/**
 * Wording rules, for a record whose register published no code.
 *
 * Substrings of the register's own published vocabulary, matched in order —
 * never a paraphrase of it. Order matters: a FINAL refusal has to beat a
 * refusal, and an opposition has to beat the publication that invited it.
 */
const BY_WORDING: { match: string; note: MilestoneNote }[] = [
  {
    match: "OPPOSITION INSTITUTED",
    note: {
      summary:
        "The Board opened a proceeding against this application. The applicant must answer within 40 days or risk judgment by default.",
      cite: "37 CFR 2.106",
    },
  },
  {
    match: "EXTENSION OF TIME TO OPPOSE",
    note: {
      summary:
        "A party asked the Board for longer to decide whether to oppose. The application does not move forward while an extension is running.",
      cite: "37 CFR 2.102",
    },
  },
  {
    match: "OPPOSITION",
    note: {
      summary:
        "The Board recorded an opposition against this application. What it decides turns on evidence the register does not publish here.",
      cite: "37 CFR 2.106",
    },
  },
  {
    match: "PUBLISHED FOR OPPOSITION",
    note: {
      summary:
        "The mark was published in the Official Gazette. Anyone who believes they would be damaged by the registration may oppose it, or ask the Board for more time to decide, within 30 days of that date.",
      cite: "37 CFR 2.101",
    },
  },
  {
    match: "FINAL REFUSAL",
    note: {
      summary:
        "A final refusal issued. It is answered by a request for reconsideration, an appeal to the Board, or both — an ordinary response no longer moves the file.",
      cite: "37 CFR 2.63(b)",
    },
  },
  {
    match: "SUSPENSION",
    note: {
      summary:
        "Examination is paused, usually behind an earlier-filed application or a foreign registration that has not yet issued.",
      cite: "TMEP 716",
    },
  },
  {
    match: "NOTICE OF ALLOWANCE",
    note: {
      summary:
        "The mark cleared opposition. A statement that it is in use falls due within six months, extendable to three years.",
      cite: "15 U.S.C. 1051(d)",
    },
  },
  {
    match: "ABANDON",
    note: {
      summary:
        "The application ended without registering. Abandonment is a lapse in prosecution, not a finding that the mark was unregistrable.",
    },
  },
  {
    match: "CANCEL",
    note: {
      summary:
        "The registration was cancelled. A cancellation for a missed maintenance filing is not an adjudication of the mark.",
    },
  },
  {
    match: "RENEW",
    note: {
      summary: "The registration was renewed for a further ten-year term.",
      cite: "15 U.S.C. 1059",
    },
  },
];

/**
 * The last line, and the one the old code should have been.
 *
 * It says only what is certain from a dated status change, and it names NO
 * register id — a reader cannot act on which system Bird read, and § What a
 * reader is never told keeps Bird's plumbing off their screen.
 */
export const GENERIC_MILESTONE = "The register recorded a change of status on this date.";

/**
 * The summary for one milestone, with its citation appended when it has one.
 *
 * Takes the code and the wording rather than a record, so it stays pure and
 * every branch is assertable at a fixed input.
 */
export function milestoneSummary(code: string | undefined, wording: string | undefined): string {
  const byCode = code?.trim() ? CODES[code.trim()] : undefined;
  const text = (wording ?? "").toUpperCase();
  const byWording = byCode ? undefined : BY_WORDING.find((rule) => text.includes(rule.match))?.note;
  const note = byCode ?? byWording;
  if (!note) return GENERIC_MILESTONE;
  return note.cite ? `${note.summary} ${note.cite}` : note.summary;
}
