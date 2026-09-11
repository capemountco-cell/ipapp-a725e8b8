/**
 * The panel's whole value rests on this parse being right about ONE thing:
 * which action the file was waiting on when it ended.
 *
 * Get that wrong and Bird tells somebody an ordinary response was due when the
 * answer was an appeal — a worse failure than the silence it replaced, because
 * it is specific and wrong. So the fixtures are live captures of the two shapes
 * a reader meets, and the assertions are about the narrative rather than about
 * row counts.
 */
import { describe, expect, it } from "vitest";
import {
  REPLY_RULES,
  parseMadridBasis,
  parseProsecutionHistory,
  readProsecution,
  replyPeriod,
  summariseAction,
  toIsoDate,
  unansweredAction,
} from "./tsdr-prosecution";
import {
  TSDR_ANSWERED_ACTION,
  TSDR_FINAL_REFUSAL,
  TSDR_LONG_REGISTRATION,
} from "./__fixtures__/tsdr-status-view";

const course = (page: string) => readProsecution(parseProsecutionHistory(page));

describe("the record this was built for", () => {
  it("reads the file oldest first, as every other list in Bird does", () => {
    const events = parseProsecutionHistory(TSDR_FINAL_REFUSAL);
    expect(events[0]?.at).toBe("2020-04-14");
    expect(events.at(-1)?.at).toBe("2021-08-30");
  });

  it("shows the applicant DID reply, which the status code cannot say", () => {
    const { milestones } = course(TSDR_FINAL_REFUSAL);
    const kinds = milestones.map((m) => m.kind);
    expect(kinds).toContain("office-action");
    expect(kinds, "the status reads 'Failure to Respond' and a response is on the file").toContain(
      "response",
    );
    expect(kinds).toContain("final-refusal");
    expect(kinds).toContain("abandoned");
  });

  it("names the FINAL refusal as the action that went unanswered", () => {
    /*
     * The one assertion this whole module exists for. Bird said "nobody
     * replied" and offered a petition to revive; the answer that was actually
     * due was a request for reconsideration or an appeal, because the thing
     * that lapsed was a final refusal.
     */
    const unanswered = unansweredAction(course(TSDR_FINAL_REFUSAL));
    expect(unanswered?.kind).toBe("final-refusal");
    expect(unanswered?.at).toBe("2021-02-16");
    expect(REPLY_RULES[unanswered!.kind]?.reply).toContain("appeal");
    expect(REPLY_RULES[unanswered!.kind]?.authority).toContain("2.63(b)");
  });

  it("collapses the three rows USPTO writes for one action into one", () => {
    // WRITTEN, E-MAILED and NOTIFICATION ... E-MAILED all carry 2021-02-16.
    const finals = course(TSDR_FINAL_REFUSAL).milestones.filter((m) => m.kind === "final-refusal");
    expect(finals).toHaveLength(1);
  });
});

describe("a file that is mostly housekeeping", () => {
  it("claims no unanswered action on a mark that went on to register", () => {
    /*
     * The bug this test exists for shipped for one browser pass: serial
     * 75975473 was examined in 1994, published in 1995 and registered in 1996,
     * and Bird reported it as having left the 1994 office action unanswered —
     * directly above a timeline showing the registration. An action anything
     * moved past was answered.
     */
    const result = course(TSDR_LONG_REGISTRATION);
    expect(result.milestones.map((m) => m.kind)).toContain("office-action");
    expect(unansweredAction(result)).toBeUndefined();
  });

  it("keeps the milestones and counts what it left out", () => {
    const result = course(TSDR_LONG_REGISTRATION);
    // Thirty-odd rows of attorney address changes and courtesy reminders.
    expect(result.administrative).toBeGreaterThan(10);
    expect(result.milestones.length).toBeLessThan(result.administrative);
    expect(result.milestones.map((m) => m.kind)).toContain("registered");
  });

  it("classifies every row as a milestone or as something counted", () => {
    // Nothing may vanish: a row is shown, called housekeeping, or called
    // unrecognised, and the three add up to what the register published.
    const events = parseProsecutionHistory(TSDR_LONG_REGISTRATION);
    const result = readProsecution(events);
    const collapsed = events.length - result.administrative - result.unclassified;
    expect(collapsed).toBeGreaterThanOrEqual(result.milestones.length);
  });
});

describe("refusals to guess", () => {
  it("returns nothing at all for a page with no history", () => {
    expect(parseProsecutionHistory("<html><body>nothing here</body></html>")).toEqual([]);
  });

  it("drops a row whose date it cannot read rather than inventing one", () => {
    const page = `Prosecution History<table><tr><td>whenever</td><td>FINAL REFUSAL E-MAILED</td></tr></table>`;
    expect(parseProsecutionHistory(page)).toEqual([]);
  });

  it("reads the register's date format and only that", () => {
    expect(toIsoDate("Aug. 30, 2021")).toBe("2021-08-30");
    expect(toIsoDate("Feb. 02, 2021")).toBe("2021-02-02");
    expect(toIsoDate("2021-08-30")).toBeUndefined();
    expect(toIsoDate("Smorgasbord 4, 2021")).toBeUndefined();
  });

  it("treats an ending as an ending, not as progress past the action", () => {
    // An abandonment after a refusal is the shape being looked for, not a sign
    // the refusal was dealt with.
    const page = `Prosecution History<table>
      <tr><td>Feb. 16, 2021</td><td>FINAL REFUSAL E-MAILED</td></tr>
      <tr><td>Aug. 30, 2021</td><td>ABANDONMENT - FAILURE TO RESPOND OR LATE RESPONSE</td></tr>
    </table>`;
    expect(unansweredAction(course(page))?.kind).toBe("final-refusal");
  });

  it("files a reply as a reply, not as another letter from the examiner", () => {
    /*
     * The register writes a response as "TEAS RESPONSE TO OFFICE ACTION
     * RECEIVED", so a bare `OFFICE ACTION` rule matched first turns the
     * applicant's own reply into a second office action — which inverts the
     * one fact this module exists to establish.
     */
    const page = `Prosecution History<table>
      <tr><td>Oct. 26, 2020</td><td>TEAS RESPONSE TO OFFICE ACTION RECEIVED</td></tr>
    </table>`;
    expect(course(page).milestones[0]?.kind).toBe("response");
  });

  it("beats FINAL against the plain refusal, which the ordering exists for", () => {
    const page = `Prosecution History<table>
      <tr><td>Feb. 16, 2021</td><td>FINAL REFUSAL E-MAILED</td></tr>
      <tr><td>May. 05, 2020</td><td>NON-FINAL ACTION E-MAILED</td></tr>
    </table>`;
    expect(course(page).milestones.map((m) => m.kind)).toEqual(["office-action", "final-refusal"]);
  });

  it("says what a reply had to do, and never what the applicant should have argued", () => {
    const advice = /\b(you should|we recommend|they should have|ought to have|would have won)\b/i;
    for (const rule of Object.values(REPLY_RULES)) {
      expect(advice.test(`${rule.asked} ${rule.reply}`)).toBe(false);
      expect(rule.authority).toMatch(/(CFR|U\.S\.C\.|TMEP)/);
      // No shouting on a customer's screen — the rule the explanation panel
      // already holds, arriving at the table beside it.
      for (const word of `${rule.asked} ${rule.reply}`.match(/\b[A-Z]{4,}\b/g) ?? []) {
        expect(["USPTO", "TMEP", "TEAS"], `shouted: ${word}`).toContain(word);
      }
    }
  });
});

/**
 * THE SUMMARY OF THE ACTION ITSELF — the block the dated list was raising a
 * question for and leaving unanswered.
 *
 * The panel's one piece of substance used to render only where a file had
 * STALLED, because `unansweredAction` deliberately returns nothing once
 * anything moved past the action. So an application proceeding perfectly
 * normally showed a list of dates with an office action in the middle of it
 * and no account of the letter at all.
 */
describe("summarising the action", () => {
  const answered = () => {
    const c = course(TSDR_ANSWERED_ACTION);
    return summariseAction(c, parseMadridBasis(TSDR_ANSWERED_ACTION));
  };

  it("runs on an action that WAS answered, which is the ordinary case", () => {
    const summary = answered();
    expect(summary?.label).toBe("Non-final office action");
    expect(summary?.action.at).toBe("2026-06-17");
    expect(summary?.answer?.at).toBe("2026-09-03");
  });

  it("reads the §66(a) field the period turns on", () => {
    expect(parseMadridBasis(TSDR_ANSWERED_ACTION)).toBe(false);
  });

  /*
   * THE TRADEMARK MODERNIZATION ACT IS THE WHOLE REASON THIS BRANCHES. Three
   * months for an ordinary application and six for a Madrid one, on actions
   * issued from 3 December 2022 — and six for everything before it. One rule
   * remembered as current is right on most records and a hundred days out on
   * the rest.
   */
  it("gives an ordinary application three months, extendable once", () => {
    const period = replyPeriod("office-action", "2026-06-17", false);
    expect(period?.months).toBe(3);
    expect(period?.closesOn).toBe("2026-09-17");
    expect(period?.extensionMonths).toBe(3);
  });

  it("gives a §66(a) application six months and no extension", () => {
    const period = replyPeriod("office-action", "2026-06-17", true);
    expect(period?.months).toBe(6);
    expect(period?.closesOn).toBe("2026-12-17");
    expect(period?.extensionMonths).toBeUndefined();
  });

  it("gives an action issued before the Act six months, whatever the basis", () => {
    expect(replyPeriod("final-refusal", "2021-02-16", false)?.closesOn).toBe("2021-08-16");
    expect(replyPeriod("final-refusal", "2021-02-16", true)?.closesOn).toBe("2021-08-16");
  });

  /*
   * A DEADLINE IS OMITTED RATHER THAN GUESSED. With the basis unread there are
   * two defensible answers three months apart, and printing either as though it
   * were exact is the confident wrong answer this codebase keeps paying for.
   */
  it("states no period at all when the page did not say which basis", () => {
    expect(replyPeriod("office-action", "2026-06-17", undefined)).toBeUndefined();
    expect(parseMadridBasis("<html><body>nothing here</body></html>")).toBeUndefined();
  });

  it("sets no deadline on an action that asks for nothing", () => {
    expect(replyPeriod("suspended", "2026-06-17", false)).toBeUndefined();
    expect(replyPeriod("examiners-amendment", "2026-06-17", false)).toBeUndefined();
  });

  it("counts the days the reply had left, against the register's own close", () => {
    const summary = answered();
    expect(summary?.period?.closesOn).toBe("2026-09-17");
    // Filed 3 September against a period closing on the 17th.
    expect(summary?.spareDays).toBe(14);
  });

  /*
   * THE STALLED FILE STILL READS CORRECTLY, and it is the FINAL refusal the
   * summary lands on rather than the non-final action the applicant did answer
   * — the distinction this whole module exists to keep.
   */
  it("summarises the final refusal on a file that stalled, not the action before it", () => {
    const c = course(TSDR_FINAL_REFUSAL);
    const summary = summariseAction(c, parseMadridBasis(TSDR_FINAL_REFUSAL));
    expect(summary?.label).toBe("Final refusal");
    expect(summary?.answer).toBeUndefined();
    expect(summary?.expectsReply).toBe(true);
  });

  /*
   * AND IT NEVER SUMMARISES THE LETTER. Every sentence the card can print
   * comes from `REPLY_RULES`, which is authored against a cited rule — so a
   * scan for the vocabulary of a reading is a scan of a closed set.
   */
  it("says what an action of that kind is, never what this one argued", () => {
    const summary = answered();
    expect(summary?.rule).toBe(REPLY_RULES["office-action"]);
    expect(summary?.rule.authority).toMatch(/CFR|TMEP|U\.S\.C\./);
  });
});
