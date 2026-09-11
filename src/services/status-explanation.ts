/**
 * Why a record has the status it has.
 *
 * A RECORD PAGE STATED A FACT AND ANSWERED NOTHING. Mark "V", serial 88867949:
 * "Abandoned — Failure to Respond", filed 10 April 2020, abandoned 30 August
 * 2021. Every word of that is retrieved and true, and a reader looking at it
 * still cannot tell what happened, whether anyone decided the mark was
 * unregistrable, or whether the register allows anything from here. The answer
 * is not in the record — it is in the register's own procedure, which USPTO
 * publishes and which this module states.
 *
 * FOUR RULES, AND EACH ONE IS WHAT KEEPS THIS SAFE TO SHIP.
 *
 * 1. **IT IS AUTHORED AND CITED, NEVER GENERATED.** Every sentence here is
 *    written against a rule that is named beside it — 37 CFR, 15 U.S.C., TMEP.
 *    A model asked "why was this abandoned?" produces a fluent paragraph about
 *    a file it has not read, and a deadline it invents is indistinguishable
 *    from one the statute sets until somebody misses it. This is the same
 *    discipline `tm-status-codes.ts` already applies to the status labels: the
 *    register's vocabulary is a table, not a guess.
 *
 * 2. **IT IS KEYED ON THE CODE, NOT ON THE WORDING.** The whole reason
 *    `nativeStatusCode` is carried through canonicalization is that USPTO's
 *    procedure is keyed on the number. `602` IS "the response period ran out
 *    under 37 CFR 2.65(a)"; the label "Abandoned — Failure to Respond" is that
 *    sentence's summary and cannot be matched back to the rule with confidence.
 *    A code with no entry falls back to its documented RANGE, and a record with
 *    no code at all falls back to the normalized status — each step says which
 *    one it took, because a general explanation offered as a specific one is
 *    the failure this product keeps meeting in new clothes.
 *
 * 3. **IT DESCRIBES THE REGISTER'S PROCEDURE. IT NEVER ADVISES.** "USPTO
 *    publishes a petition to revive under 37 CFR 2.66, filed within two months
 *    of the notice of abandonment" is a fact about the register. "You should
 *    petition to revive" is legal advice on evidence Bird does not hold, and
 *    § Out of scope forbids it outright — as it forbids saying whether this
 *    mark was registrable, whether the refusal was right, or what it is worth.
 *    Every route below is phrased as what the register ALLOWS, never as what
 *    the reader should do, and a route whose window has closed says so rather
 *    than being quietly dropped: "this cannot be revived any more" is the most
 *    decision-relevant sentence on the panel and hiding it would be the worst
 *    kind of tact.
 *
 * 4. **A DEADLINE IS COMPUTED FROM A DATE ON THIS RECORD, AND SAYS WHAT IT
 *    MEASURED FROM.** The statute measures revival from the date USPTO issued
 *    the NOTICE of abandonment; the index publishes the date the abandonment
 *    was RECORDED, which is close and is not the same date. So a window states
 *    its anchor, states that Bird used a stand-in when it did, and the reader
 *    can see the arithmetic. Inventing the missing anchor would produce a
 *    confident wrong deadline, which is worse than an honest approximate one.
 *
 * Pure, and `now` is an argument — the rule `display.ts` already follows, so
 * every window is asserted at a fixed instant rather than observed.
 */
import type { AssetStatus, AssetType, IpAsset, RegisterId } from "@/domain/types";

/* ---------- shapes ---------- */

/** A route the register itself publishes out of this state. Never a suggestion. */
export interface StatusRoute {
  title: string;
  detail: string;
  /** The rule that publishes it, cited so a reader can check it. */
  authority: string;
  window?: ResolvedWindow | undefined;
}

export interface ResolvedWindow {
  /** ISO date the window opens, when the register sets one. */
  opensOn?: string | undefined;
  /** ISO date it closes. */
  closesOn: string;
  /** ISO date a surcharged grace period ends, where the register publishes one. */
  graceEndsOn?: string | undefined;
  state: "not-yet" | "open" | "grace" | "closed";
  /** What the register measures the window from. */
  anchorName: string;
  /** The date Bird actually measured from. */
  measuredFrom: string;
  /** Set when `measuredFrom` stands in for `anchorName` — then it must be said. */
  proxyNote?: string | undefined;
}

/** One thing the record's own dates say that the event list does not. */
export interface CourseNote {
  text: string;
}

export interface StatusExplanation {
  /** The register's own words for this state. */
  headline: string;
  /**
   * ONE SENTENCE CARRYING THE ANSWER, set at reading size above the rest.
   *
   * The panel shipped as three paragraphs at one weight and one colour, which
   * gives a reader no entry point at all — the finding and the background look
   * equally important, so the eye starts at the top and reads everything or
   * gives up. A lead is what the rest of this product already does with
   * `verdictLines`: state the answer, then show the working.
   */
  lead: string;
  /** What that state IS, in the register's procedure. The supporting half. */
  meaning: string[];
  /** What this record's own dates add. */
  course: CourseNote[];
  routes: StatusRoute[];
  /** What Bird does not know about this record. Never empty. */
  limits: string[];
  /** How the explanation was keyed — printed, because a general one is not a specific one. */
  basis: "code" | "code-range" | "status";
  /** The register's own code, when the explanation was keyed on one. */
  code?: string | undefined;
}

/* ---------- dates ---------- */

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `2021-08-30` → `30 August 2021`. Absent rather than invented. */
export function longDate(iso: string | undefined): string | undefined {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!parts) return undefined;
  const month = MONTHS[Number(parts[2]) - 1];
  if (!month) return undefined;
  return `${Number(parts[3])} ${month} ${parts[1]}`;
}

/**
 * Months added in UTC, clamped to the end of a short month.
 *
 * `new Date(2021, 0, 31)` plus one month rolls into March by default, which
 * would put a deadline a reader acts on three days after the real one. USPTO's
 * own rule is that a period ending on a date that does not exist ends on the
 * last day of that month.
 *
 * EXPORTED BECAUSE THE ACTION SUMMARY NEEDS THE SAME ARITHMETIC. A reply period
 * runs in calendar months exactly as a revival window does, and a second copy
 * of the clamp is a second chance to roll 31 January into 3 March — invariant
 * 5's rule arriving at a deadline.
 */
export function addMonths(iso: string, months: number): string | undefined {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!parts) return undefined;
  const year = Number(parts[1]);
  const month = Number(parts[2]) - 1 + months;
  const day = Number(parts[3]);
  const target = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const clamped = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay)),
  );
  return clamped.toISOString().slice(0, 10);
}

/**
 * "1 year, 4 months", for the span the event list leaves a reader to work out.
 *
 * COUNTED IN CALENDAR MONTHS, NOT IN AVERAGED DAYS. Dividing the elapsed days
 * by 30.44 puts 10 April 2020 to 30 August 2021 at "1 year, 5 months", which is
 * a month past where a reader counting on their fingers lands — the true answer
 * is a year, four months and twenty days, and the twenty days are what the
 * average rounds up into a whole month it did not earn. A span printed beside
 * two dates a reader can see is one they will check.
 *
 * Whole COMPLETED months, so a partial month is dropped rather than rounded;
 * under one month it reports days, where a month figure would be noise.
 */
export function spanBetween(from: string, to: string): string | undefined {
  const start = /^(\d{4})-(\d{2})-(\d{2})/.exec(from);
  const end = /^(\d{4})-(\d{2})-(\d{2})/.exec(to);
  if (!start || !end) return undefined;

  const a = Date.UTC(Number(start[1]), Number(start[2]) - 1, Number(start[3]));
  const b = Date.UTC(Number(end[1]), Number(end[2]) - 1, Number(end[3]));
  if (b < a) return undefined;

  let months = (Number(end[1]) - Number(start[1])) * 12 + (Number(end[2]) - Number(start[2]));
  if (Number(end[3]) < Number(start[3])) months -= 1;

  if (months < 1) {
    const days = Math.round((b - a) / 86_400_000);
    return `${days} day${days === 1 ? "" : "s"}`;
  }

  const years = Math.floor(months / 12);
  const rest = months % 12;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (!years) return plural(months, "month");
  if (!rest) return plural(years, "year");
  return `${plural(years, "year")}, ${plural(rest, "month")}`;
}

/**
 * The window as something SCANNABLE, for the chip on the action's title line.
 *
 * "This window closed 30 October 2021" was the fourth line of a paragraph, and
 * it is the single fact a reader is hunting for: can I still do this? A chip
 * answers it before the paragraph is read.
 *
 * MONOCHROME, AND THAT IS § Design RATHER THAN RESTRAINT. Green, yellow, black
 * and grey already mean registered, pending, dead and undetermined on this very
 * screen. A fifth meaning for a colour would blunt four that carry register
 * facts, so `live` drives WEIGHT — a filled chip against an outlined one.
 *
 * A FUTURE WINDOW CARRIES ITS YEAR RATHER THAN A WORD, because "not yet" tells
 * a reader nothing they cannot already see and the year is what they are
 * actually looking for.
 */
export interface WindowChip {
  label: string;
  live: boolean;
}

export function windowChip(w: ResolvedWindow): WindowChip {
  if (w.state === "closed") return { label: "Closed", live: false };
  if (w.state === "grace") return { label: "Grace period", live: true };
  if (w.state === "open") return { label: "Open", live: true };
  const year = (w.opensOn ?? w.closesOn).slice(0, 4);
  return { label: year, live: false };
}

/* ---------- window specs ---------- */

type Anchor = "status" | "registration" | "filing";

interface WindowSpec {
  anchor: Anchor;
  /** Months after the anchor the window opens. Omitted means "at once". */
  opensAfterMonths?: number;
  closesAfterMonths: number;
  /** Further months the register allows on a surcharge. */
  graceMonths?: number;
  /**
   * Months between one occurrence of the window and the next, for a filing the
   * register asks for again and again.
   *
   * A renewal is not one deadline, it is a deadline every ten years — and a
   * registration from 1998 that is still live has had two of them and has a
   * third coming. Resolving the first occurrence and printing it would tell a
   * reader their renewal window closed in 2008, which is true, useless, and
   * reads as the registration being in trouble.
   */
  repeatEveryMonths?: number;
  /** What the register measures from, in its own terms. */
  anchorName: string;
  /** Required when the anchor date Bird holds is not the date the rule names. */
  proxyNote?: string;
}

function anchorDate(asset: IpAsset, anchor: Anchor): string | undefined {
  if (anchor === "registration") return asset.registrationDate;
  if (anchor === "filing") return asset.filingDate;
  // The status date is the last dated status event — the transition that put
  // the record in the state being explained.
  return [...asset.statusEvents].sort((a, b) => a.at.localeCompare(b.at)).at(-1)?.at;
}

function resolveWindow(spec: WindowSpec, asset: IpAsset, now: Date): ResolvedWindow | undefined {
  const from = anchorDate(asset, spec.anchor);
  if (!from) return undefined;

  const today = now.toISOString().slice(0, 10);

  /*
   * How many whole repeats have already gone by. Resolved by walking rather
   * than by dividing, because the walk uses the same month arithmetic as the
   * dates themselves and so cannot disagree with them at a month boundary.
   */
  let offset = 0;
  if (spec.repeatEveryMonths) {
    for (let i = 0; i < 20; i += 1) {
      const closes = addMonths(from, spec.closesAfterMonths + offset);
      if (!closes || closes >= today) break;
      offset += spec.repeatEveryMonths;
    }
  }

  const opensOn = spec.opensAfterMonths
    ? addMonths(from, spec.opensAfterMonths + offset)
    : undefined;
  const closesOn = addMonths(from, spec.closesAfterMonths + offset);
  if (!closesOn) return undefined;
  const graceEndsOn = spec.graceMonths
    ? addMonths(from, spec.closesAfterMonths + spec.graceMonths + offset)
    : undefined;

  const state: ResolvedWindow["state"] =
    opensOn && today < opensOn
      ? "not-yet"
      : today <= closesOn
        ? "open"
        : graceEndsOn && today <= graceEndsOn
          ? "grace"
          : "closed";

  return {
    opensOn,
    closesOn,
    graceEndsOn,
    state,
    anchorName: spec.anchorName,
    measuredFrom: from,
    proxyNote: spec.proxyNote,
  };
}

/* ---------- the routes ---------- */

interface RouteSpec {
  title: string;
  detail: string;
  authority: string;
  window?: WindowSpec;
}

const REVIVE: RouteSpec = {
  title: "A petition to revive the application",
  detail:
    "USPTO revives an application abandoned for failure to respond where the delay was unintentional. The petition carries a fee, a statement that the delay was unintentional, and the response that was never filed. It is decided by the Office; filing one is not the same as it being granted.",
  authority: "37 CFR 2.66",
  window: {
    anchor: "status",
    closesAfterMonths: 2,
    anchorName: "the date USPTO issued the notice of abandonment",
    proxyNote:
      "The register does not publish the notice date in the record Bird retrieved, so this is measured from the date the abandonment itself was recorded. The two are usually close and are not the same date.",
  },
};

const REFILE: RouteSpec = {
  title: "A new application for the same mark",
  detail:
    "Nothing on the register bars filing again. An abandoned application is not itself a ground of refusal — only a live registration or an earlier pending application is cited against a later one under 15 U.S.C. §1052(d). A new application is examined from the beginning and takes a new filing date; the earlier one's date is not recovered, and anything filed in between now sits ahead of it.",
  authority: "15 U.S.C. §1052(d)",
};

const REFILE_AFTER_DEATH: RouteSpec = {
  title: "A new application for the same mark",
  detail:
    "A registration that has been cancelled or has expired is not itself a ground of refusal against a later application, so the register does not stand in the way of filing again. A new application is examined from the beginning under a new filing date, and any rights that rested on the old registration's date are not carried over to it.",
  authority: "15 U.S.C. §1052(d)",
};

const DIRECTOR_PETITION: RouteSpec = {
  title: "A petition to the Director",
  detail:
    "USPTO publishes a petition to the Director for situations its rules do not otherwise cover, including a filing made in error. It is discretionary and is not a second route to the outcomes the rules above set deadlines for.",
  authority: "37 CFR 2.146",
};

const SECTION_8: RouteSpec = {
  title: "The first maintenance filing",
  detail:
    "A registration is kept alive by a declaration that the mark is still in use, filed between the fifth and sixth anniversary of registration, with a further six months available on a surcharge. A registration for which the register records no accepted declaration is cancelled, and USPTO does not reinstate one that was — except to correct an error of its own.",
  authority: "15 U.S.C. §1058",
  window: {
    anchor: "registration",
    opensAfterMonths: 60,
    closesAfterMonths: 72,
    graceMonths: 6,
    anchorName: "the registration date",
  },
};

const RENEWAL: RouteSpec = {
  title: "Renewal, every ten years",
  detail:
    "A registration runs in ten-year terms. Each renewal is filed in the year before the term ends, together with a further declaration that the mark is still in use, and six further months are available on a surcharge. This is the next term boundary the register's own dates put on this registration.",
  authority: "15 U.S.C. §1058, §1059",
  window: {
    anchor: "registration",
    opensAfterMonths: 108,
    closesAfterMonths: 120,
    graceMonths: 6,
    repeatEveryMonths: 120,
    anchorName: "the registration date",
  },
};

const SECTION_15: RouteSpec = {
  title: "A declaration of incontestability",
  detail:
    "After five consecutive years of continuous use following registration, the owner may file a declaration that makes the registration incontestable — which narrows the grounds on which it can later be challenged. It is optional; a registration is fully in force without it.",
  authority: "15 U.S.C. §1065",
};

const NO_REVIVAL_AFTER_CANCELLATION: RouteSpec = {
  title: "The register does not reinstate this",
  detail:
    "USPTO does not revive or reinstate a registration cancelled or expired for a maintenance filing that was not made or not accepted, except to correct an error of its own. There is no petition that restores the registration on the merits.",
  authority: "TMEP 1604.04, 1606",
};

/* ---------- the notes ---------- */

interface Note {
  /**
   * Authored ONLY where the first paragraph is too long to be a headline.
   * Where it is absent the first paragraph IS the lead and is not repeated
   * below it — most of these entries already open with their own summary
   * sentence, and a second field restating it is a fact said twice.
   */
  lead?: string;
  meaning: string[];
  routes: RouteSpec[];
}

/**
 * USPTO trademark status codes, explained.
 *
 * Only codes whose procedure is documented get an entry. Everything else falls
 * to the range table below and then to the normalized status, and the panel
 * says which — see rule 2 in the header.
 */
const US_TM_CODES: Record<string, Note> = {
  "601": {
    meaning: [
      "The applicant withdrew the application. An express abandonment is filed by the applicant or their attorney and takes the application out of prosecution at once.",
      "The register records no refusal here. The application ended because it was withdrawn, not because examination found a bar to it — so nothing on this record says anything about whether the mark could be registered.",
    ],
    routes: [DIRECTOR_PETITION, REFILE],
  },
  "602": {
    lead: "This ended on a deadline, not on a decision.",
    meaning: [
      "USPTO issued an office action — a letter from the examining attorney raising a refusal, a requirement, or both — and the period to answer it ran out with no complete response on file. The application went abandoned when it did.",
      /*
       * IT DOES NOT SAY NOBODY REPLIED, AND IT USED TO. A `602` says a period
       * ran out; it cannot say WHICH one. On serial 88867949 the applicant
       * answered the first office action and it was the FINAL refusal that
       * lapsed — so the flat sentence was false on the record this panel was
       * built for. Which action went unanswered is a question only the file
       * can settle, and the section above settles it when the file is reached.
       */
      "Whatever was last put to the applicant was never answered, so it was never decided either. Nothing on this record says the mark could not have been registered.",
      "The response period is set by when the office action issued. Actions issued before 3 December 2022 allowed six months; from that date the Trademark Modernization Act shortened it to three months for most applications, extendable once by a further three on request and a fee.",
    ],
    routes: [REVIVE, REFILE],
  },
  "604": {
    lead: "Somebody contested this application, and the Board decided it.",
    meaning: [
      "The application ended following a decision in a proceeding between parties before the Trademark Trial and Appeal Board — an opposition or a cancellation.",
      "That means somebody contested this application and the Board decided the matter. The decision, the pleadings and the evidence are the Board's record and are not part of the case file Bird retrieved.",
    ],
    routes: [
      {
        title: "Review of the Board's decision",
        detail:
          "USPTO publishes two routes of review from a Board decision: an appeal to the Court of Appeals for the Federal Circuit, or a civil action in a district court. Both run on deadlines measured from the decision, which is not a date this record carries.",
        authority: "15 U.S.C. §1071",
      },
      REFILE,
    ],
  },
  "606": {
    lead: "This one got through examination and ended on a use requirement.",
    meaning: [
      "This was an intent-to-use application. It cleared examination and a Notice of Allowance issued — but a mark filed on intent to use does not register until the owner files a statement that the mark is actually in use in commerce, and the register records no such statement.",
      "The applicant had six months from the notice to file that statement or to ask for more time, and extensions are available in six-month blocks up to three years from the notice. The application went abandoned when that ran out.",
      "So this application got through examination. It ended on a use requirement, not on a refusal.",
    ],
    routes: [REVIVE, REFILE],
  },
  "622": {
    meaning: [
      "USPTO recorded this serial number as misassigned. It is an administrative correction to the Office's own numbering rather than a statement about a mark, and the case this number was meant to identify sits elsewhere on the register.",
    ],
    routes: [],
  },
  "630": {
    lead: "Nothing has been examined yet.",
    meaning: [
      "The application has been filed and is waiting in the queue. USPTO has not yet assigned it to an examining attorney, which typically happens some months after filing.",
      "Nothing has been examined. No refusal has been raised and none has been ruled out.",
    ],
    routes: [],
  },
  "640": {
    meaning: [
      "The examining attorney has written an office action — a refusal, a requirement, or both — and the register records it as counted but not yet sent. The response period starts when it is sent, not now.",
    ],
    routes: [],
  },
  "641": {
    lead: "The application is live, and a clock is running on it.",
    meaning: [
      "The examining attorney issued an office action: a letter raising a refusal, a requirement, or both, which the applicant has to answer for the application to stay alive.",
      "The application is live and the clock is running. It is the response period, not the refusal, that decides whether it survives — an application abandoned here is abandoned for silence rather than for anything anyone decided.",
      "The office action itself sets out what was raised. It is correspondence in the case file at USPTO and is not part of the record Bird retrieved.",
    ],
    routes: [
      {
        title: "A response to the office action",
        detail:
          "USPTO allows three months to respond to an office action issued on or after 3 December 2022, extendable once by a further three months on request and a fee. Actions issued before that date allowed six months. An application with no complete response on file when the period ends goes abandoned.",
        authority: "37 CFR 2.62(a), 2.65(a)",
        window: {
          anchor: "status",
          closesAfterMonths: 3,
          graceMonths: 3,
          // No proxy note: a `641` status IS the mailing, so the date the
          // register publishes is the date the rule measures from — and the
          // detail above already says which period applies to which action.
          anchorName: "the date the office action issued",
        },
      },
    ],
  },
  "654": {
    meaning: [
      "The application is suspended and USPTO has checked it and left it suspended.",
      "Suspension is not a refusal. A file is held while something outside it resolves — most often an earlier-filed application that would bar this one if it registers, or a foreign registration this application relies on and which has not issued. The application stays live throughout, and USPTO reviews a suspended file periodically.",
    ],
    routes: [],
  },
  "661": {
    meaning: [
      "A response to the office action was filed and has been entered on the record. The examining attorney will act on it — by withdrawing what was raised and approving the application, or by issuing a further action.",
    ],
    routes: [],
  },
  "680": {
    meaning: [
      "Examination is over and the examining attorney has approved the application for publication. Whatever was raised, if anything was, has been resolved.",
      "The next step is publication in the Official Gazette, which opens a period in which anyone who believes they would be damaged by the registration can oppose it.",
    ],
    routes: [],
  },
  "681": {
    meaning: [
      "An administrative review before publication or registration is complete. The application is moving forward; the label reads like an ending and is not one.",
    ],
    routes: [],
  },
  "686": {
    lead: "Examination is over. The register is now giving everyone else a chance to object.",
    meaning: [
      "The mark has been published in the Official Gazette, which is what opens that chance.",
      "Anyone who believes they would be damaged by the registration has thirty days from publication to oppose it, or to ask the Board for more time to do so. If nobody does, a use-based application goes on to registration and an intent-to-use application goes on to a Notice of Allowance.",
    ],
    routes: [
      {
        title: "The opposition period",
        detail:
          "Thirty days from publication in which any party who believes they would be damaged may file an opposition, or request an extension of time to oppose. Requests for extra time are commonly granted, so a file can sit here longer than thirty days.",
        authority: "15 U.S.C. §1063",
        window: {
          anchor: "status",
          closesAfterMonths: 1,
          anchorName: "the publication date",
          proxyNote:
            "The statutory period is thirty days and this is drawn as one month, so read it as the shape of the window rather than the exact day it ends.",
        },
      },
    ],
  },
  "688": {
    lead: "Everything is done except proof that the mark is in use.",
    meaning: [
      "A Notice of Allowance has issued. This application cleared examination and survived publication — the only thing standing between it and registration is proof that the mark is in use.",
      "It was filed on an intent to use, so it does not register on the strength of the intention. The owner has six months from the notice to file a Statement of Use, or to request more time; extensions run in six-month blocks up to three years from the notice.",
    ],
    routes: [
      {
        title: "A Statement of Use, or a request for more time",
        detail:
          "Six months from the Notice of Allowance to file a statement that the mark is in use in commerce, with a specimen, or to request a further six months. Up to five extension requests are available, to a limit of three years from the notice. An application with neither on file when the period ends goes abandoned.",
        authority: "37 CFR 2.88, 2.89",
        window: {
          anchor: "status",
          closesAfterMonths: 6,
          anchorName: "the date the Notice of Allowance issued",
        },
      },
    ],
  },
  "689": {
    meaning: [
      "USPTO withdrew the Notice of Allowance and pulled the application back into examination. The word reads like an ending and is the opposite of one — the application is alive and in prosecution again.",
    ],
    routes: [],
  },
  "690": {
    meaning: [
      "USPTO cancelled the Notice of Allowance and returned the application to examination. The right is alive; the notice, not the application, is what was cancelled.",
    ],
    routes: [],
  },
  "692": {
    meaning: [
      "USPTO withdrew the application from publication and returned it to examination — usually because something was found that needed to be raised before the mark went to the Official Gazette. The application is live.",
    ],
    routes: [],
  },
  "693": {
    meaning: [
      "USPTO withdrew the mark from registration and restored jurisdiction over the file to the examining attorney. It is back in prosecution rather than finished.",
    ],
    routes: [],
  },
  "694": {
    meaning: [
      "USPTO withdrew the mark from registration and returned the file to examination. The application is live; nothing here is a refusal.",
    ],
    routes: [],
  },
  "700": {
    meaning: [
      "The mark is registered on the Principal Register.",
      "Three things stand behind that. An examining attorney examined the mark against the statutory bars — that it is not merely descriptive, not deceptive, not confusingly similar to a mark already on the register, and so on. It was then published in the Official Gazette, and either nobody opposed it or an opposition did not succeed. And for a use-based filing, use in commerce was shown.",
      "A registration is not permanent. It stays on the register only while the owner keeps making the filings below.",
    ],
    routes: [SECTION_8, RENEWAL, SECTION_15],
  },
  "701": {
    meaning: [
      "The mark is registered and USPTO has accepted the declaration of continued use that falls between the fifth and sixth anniversary of registration. The first maintenance hurdle is behind it.",
      "The next one is the ten-year renewal, which combines a further declaration of use with a renewal application.",
    ],
    routes: [RENEWAL, SECTION_15],
  },
  "702": {
    lead: "Registered, maintained, and incontestable.",
    meaning: [
      "The mark is registered, its declaration of continued use has been accepted, and its declaration of incontestability has been acknowledged.",
      "Incontestability narrows the grounds on which the registration can later be challenged — it can no longer be attacked on the ground that the mark is merely descriptive, for instance. It is not immunity: a registration can still be cancelled for becoming generic, for abandonment, and on several other grounds the statute keeps open.",
    ],
    routes: [RENEWAL],
  },
  "710": {
    lead: "A maintenance filing was missed. Nobody challenged the mark.",
    meaning: [
      "The registration was cancelled because the register records no accepted declaration of continued use in the window the statute sets — between the fifth and sixth anniversary of registration, with six further months available on a surcharge.",
      "This is an administrative ending rather than a contested one. Nobody challenged the mark: the registration ended because a maintenance filing was not made or was not accepted, and the register says nothing about whether the mark was still in use.",
    ],
    routes: [NO_REVIVAL_AFTER_CANCELLATION, REFILE_AFTER_DEATH],
  },
  "711": {
    meaning: [
      "The registrant surrendered the registration for cancellation. The owner asked USPTO to cancel it; nobody took it away.",
    ],
    routes: [REFILE_AFTER_DEATH],
  },
  "733": {
    meaning: [
      "This is an intent-to-use application with a Notice of Allowance, and USPTO has granted the fourth request for more time to file the Statement of Use.",
      "Granted here means the extension was granted, not the registration. Each extension buys six months and the statute stops at three years from the notice, so a fourth one means the file is well into the second half of that allowance.",
    ],
    routes: [],
  },
  "783": {
    meaning: [
      "A Board proceeding touching the Statement of Use has been decided and entry of judgement is deferred. The application is still live.",
    ],
    routes: [],
  },
  "800": {
    meaning: [
      "The registration has been renewed. A renewal covers a further ten-year term and is filed together with a declaration that the mark is still in use.",
      "The next renewal falls in the year before the end of that term, with six further months available on a surcharge.",
    ],
    routes: [RENEWAL],
  },
  "900": {
    lead: "The ten-year term ran out and no renewal was accepted.",
    meaning: [
      "A renewal is due in the year before each ten-year anniversary, with six further months available on a surcharge.",
      "Like a cancellation for a missed declaration, this is administrative. Nobody challenged the mark; the term simply ran out.",
    ],
    routes: [NO_REVIVAL_AFTER_CANCELLATION, REFILE_AFTER_DEATH],
  },
};

/**
 * Documented ranges, for a code with no entry above.
 *
 * The same table `tm-status-codes.ts` uses to bucket a status it cannot name
 * exactly, put to the same use here: a defensible general statement rather than
 * a specific one nobody published.
 */
const US_TM_RANGES: Array<{ from: number; to: number; note: Note }> = [
  {
    from: 600,
    to: 619,
    note: {
      meaning: [
        "This is an abandonment code. The application is out of prosecution: it was withdrawn, or a period it had to meet ran out.",
        "An abandonment is not a ruling that the mark could not be registered. Where a file ends on a deadline rather than on a decision, what was raised was never decided.",
      ],
      routes: [REVIVE, REFILE],
    },
  },
  {
    from: 630,
    to: 679,
    note: {
      meaning: [
        "This is an examination code. The application is live and in front of an examining attorney — being read, acted on, responded to, or held.",
        "Nothing has been finally decided. The correspondence that says what has been raised is in the case file at USPTO and is not part of the record Bird retrieved.",
      ],
      routes: [],
    },
  },
  {
    from: 680,
    to: 699,
    note: {
      meaning: [
        "This is a publication or allowance code. The application has cleared examination and is in the stretch between approval and registration — publication for opposition, a Notice of Allowance, or a step USPTO took to pull it back into examination.",
        "A code in this range that reads like an ending — withdrawn, cancelled — is a return to prosecution rather than the end of the application.",
      ],
      routes: [],
    },
  },
  {
    from: 700,
    to: 709,
    note: {
      meaning: [
        "This is a registration-maintenance code. The mark is on the register, and this code records where it stands in the filings that keep it there.",
      ],
      routes: [SECTION_8, RENEWAL],
    },
  },
  {
    from: 710,
    to: 716,
    note: {
      meaning: [
        "This is a cancellation code. The registration is off the register.",
        "A cancellation may be administrative — a maintenance filing not made or not accepted — or the outcome of a proceeding in which somebody contested the mark. The code alone does not say which, and the two mean very different things.",
      ],
      routes: [REFILE_AFTER_DEATH],
    },
  },
  {
    from: 718,
    to: 743,
    note: {
      meaning: [
        "This is an intent-to-use extension code. The application has a Notice of Allowance and the owner is buying time to file the statement that the mark is in use.",
        "Each extension runs six months and the statute stops at three years from the notice.",
      ],
      routes: [],
    },
  },
  {
    from: 744,
    to: 799,
    note: {
      meaning: [
        "This is a Statement of Use code. The application was allowed on an intent to use and the statement that the mark is in use in commerce is being filed, examined or decided.",
      ],
      routes: [],
    },
  },
];

/* ---------- fallbacks by normalized status ---------- */

const US_TM_BY_STATUS: Record<AssetStatus, Note> = {
  registered: {
    meaning: [
      "The mark is on the US register. It was examined against the statutory bars, published for opposition, and either nobody opposed it or an opposition did not succeed.",
      "It stays there only while the owner keeps filing: a declaration of continued use between the fifth and sixth anniversary, and a renewal with a further declaration every ten years.",
    ],
    routes: [SECTION_8, RENEWAL, SECTION_15],
  },
  granted: {
    meaning: ["The right issued and is on the register."],
    routes: [],
  },
  allowed: {
    meaning: [
      "A Notice of Allowance has issued. The application cleared examination and publication, and registers once the owner files a statement that the mark is in use in commerce.",
      "There is a deadline on that statement — six months from the notice, extendable in six-month blocks to three years.",
    ],
    routes: [],
  },
  pending: {
    lead: "It is still being examined.",
    meaning: [
      "The application is live and in prosecution. It has not been refused and it has not registered.",
      "Nothing on the record says how examination will end. An application at this stage may register, may be refused, or may end because a period ran out.",
    ],
    routes: [],
  },
  abandoned: {
    lead: "This never became a registration.",
    meaning: [
      "It is out of prosecution: no examination of it will go any further.",
      "Abandonment is usually a deadline rather than a decision — a period ran out with nothing on file. Where that is what happened, whatever the examining attorney raised was never answered and was never decided either.",
    ],
    routes: [REVIVE, REFILE],
  },
  cancelled: {
    meaning: [
      "The registration is off the register.",
      "A cancellation may be administrative — a maintenance filing not made or not accepted — or the outcome of a proceeding in which somebody contested the mark. The record does not say which here.",
    ],
    routes: [REFILE_AFTER_DEATH],
  },
  expired: {
    meaning: [
      "The registration reached the end of a ten-year term and the register records no renewal it accepted.",
      "This is administrative. Nobody challenged the mark; the term ran out.",
    ],
    routes: [NO_REVIVAL_AFTER_CANCELLATION, REFILE_AFTER_DEATH],
  },
  unknown: {
    meaning: [
      "The register published a status Bird could not resolve to one of its own buckets, so nothing here says whether this right is live.",
      "That is a gap in what Bird maps, not a fault in the record: USPTO uses more status codes than any one portfolio reveals, and an unrecognised one is reported as undetermined rather than guessed at.",
    ],
    routes: [],
  },
};

const PATENT_BY_STATUS: Record<AssetStatus, Note> = {
  granted: {
    lead: "The patent issued and is enforceable, while its fees are paid.",
    meaning: [
      "The patent has issued. An examiner examined the claims against the prior art and allowed them, and the grant is enforceable from its issue date.",
      "It runs for twenty years from the earliest non-provisional filing date it claims, and it stays in force only while maintenance fees are paid.",
    ],
    routes: [
      {
        title: "Maintenance fees",
        detail:
          "A US utility patent needs a maintenance fee at three and a half, seven and a half, and eleven and a half years from grant, each with a six-month grace period on a surcharge. A patent for which none is paid expires. Design and plant patents carry no maintenance fees.",
        authority: "37 CFR 1.362",
      },
    ],
  },
  registered: {
    meaning: ["The right issued and is on the register."],
    routes: [],
  },
  allowed: {
    meaning: [
      "The examiner has allowed the claims. A notice of allowance has issued and the patent grants once the issue fee is paid.",
    ],
    routes: [],
  },
  pending: {
    meaning: [
      "The application is live and in examination. Claims may still be amended, refused, argued and allowed.",
      "Nothing on the record says how it will end. What has been raised so far is in the file history at USPTO and is not part of the record Bird retrieved.",
    ],
    routes: [],
  },
  abandoned: {
    lead: "This ended on a deadline, not on a decision.",
    meaning: [
      "The application is out of prosecution. In almost every case that means a reply to an Office action was not filed within the period allowed, and the application went abandoned when that period ran out.",
      "As with a trademark, the ending is usually a deadline rather than a decision: what the examiner rejected was never answered and was never finally decided.",
    ],
    routes: [
      {
        title: "A petition to revive the application",
        detail:
          "USPTO revives an abandoned application where the entire delay was unintentional. The petition carries a fee, the reply that was not filed, and a statement that the delay was unintentional. There is no fixed deadline, but the Office may require an explanation where the delay was long.",
        authority: "37 CFR 1.137",
      },
      {
        title: "A continuing application",
        detail:
          "Where a related application was still pending when this one was abandoned, the subject matter may carry on in that one and keep the earlier filing date. Once nothing related is pending, that route is closed.",
        authority: "35 U.S.C. §120",
      },
    ],
  },
  expired: {
    lead: "The patent is no longer in force.",
    meaning: [
      "Either its twenty-year term ran out, or a maintenance fee was not paid.",
      "An expired patent stays on the register as published prior art; what ends is the right to stop anyone else.",
    ],
    routes: [
      {
        title: "Reinstatement after an unpaid maintenance fee",
        detail:
          "Where a patent expired because a maintenance fee was not paid, USPTO accepts a delayed payment if the delay was unintentional, with a petition and a surcharge. A patent that reached the end of its twenty-year term cannot be reinstated at all.",
        authority: "37 CFR 1.378",
      },
    ],
  },
  cancelled: {
    meaning: [
      "The claims were cancelled — through a proceeding at USPTO, or by the patent owner. The record here does not say which.",
    ],
    routes: [],
  },
  unknown: {
    meaning: [
      "The register published a status Bird could not resolve, so nothing here says whether this right is in force.",
    ],
    routes: [],
  },
};

const EU_TM_BY_STATUS: Record<AssetStatus, Note> = {
  registered: {
    lead: "One right covering all 27 member states.",
    meaning: [
      "It is an EU trade mark rather than a bundle of national rights, so it is examined, opposed and renewed as a single registration.",
      "It runs ten years from its filing date and is renewable indefinitely in ten-year terms. After five years of registration it becomes vulnerable to cancellation if it has not been put to genuine use.",
    ],
    routes: [
      {
        title: "Renewal",
        detail:
          "An EU trade mark is renewed for further ten-year terms. The request is made in the six months before the term ends, with six further months available on an additional fee.",
        authority: "Article 53 EUTMR",
      },
    ],
  },
  granted: { meaning: ["The right issued and is on the register."], routes: [] },
  allowed: {
    meaning: ["The application has been accepted and is on its way to registration."],
    routes: [],
  },
  pending: {
    lead: "It is still in prosecution at the EU office.",
    meaning: [
      "The application is live at the EU Intellectual Property Office — filed, being examined, published, or opposed.",
      "An EU application is published and then open to opposition for three months. An opposition does not end an application; it is decided.",
    ],
    routes: [
      {
        title: "The opposition period",
        detail:
          "Three months from publication in which the owner of an earlier right may oppose the application. An opposition is decided by the Office and may succeed in part, leaving the application alive for the goods and services it did not touch.",
        authority: "Article 46 EUTMR",
      },
    ],
  },
  abandoned: {
    meaning: [
      "The application was withdrawn or refused and is out of prosecution. It never became an EU trade mark.",
    ],
    routes: [],
  },
  cancelled: {
    meaning: [
      "The registration is off the EU register — surrendered by its owner, or removed following a decision.",
    ],
    routes: [],
  },
  expired: {
    meaning: [
      "The registration reached the end of a ten-year term without a renewal the Office accepted.",
    ],
    routes: [],
  },
  unknown: {
    meaning: [
      "The register published a status Bird could not resolve, so nothing here says whether this right is live.",
    ],
    routes: [],
  },
};

/* ---------- assembly ---------- */

function isUsTrademark(asset: IpAsset, register: RegisterId | undefined): boolean {
  return asset.type === "trademark" && register !== "euipo-esearch";
}

function noteFor(
  asset: IpAsset,
  code: string | undefined,
  register: RegisterId | undefined,
): { note: Note; basis: StatusExplanation["basis"] } {
  if (asset.type === "patent") return { note: PATENT_BY_STATUS[asset.status], basis: "status" };

  if (register === "euipo-esearch") {
    return { note: EU_TM_BY_STATUS[asset.status], basis: "status" };
  }

  const key = (code ?? "").trim();
  const exact = key ? US_TM_CODES[key] : undefined;
  if (exact) return { note: exact, basis: "code" };

  const numeric = Number(key);
  const range =
    Number.isFinite(numeric) && key
      ? US_TM_RANGES.find((r) => numeric >= r.from && numeric <= r.to)
      : undefined;
  if (range) return { note: range.note, basis: "code-range" };

  return { note: US_TM_BY_STATUS[asset.status], basis: "status" };
}

/**
 * What this record's own dates say that the event list does not.
 *
 * The status history already prints the events; repeating them here would be
 * the profile header's duplicate-name defect arriving in a new panel. What it
 * cannot show is the SPAN between them and what is missing from between them,
 * which is most of what a reader is trying to work out.
 */
function courseFor(asset: IpAsset, register: RegisterId | undefined): CourseNote[] {
  const notes: CourseNote[] = [];
  const events = [...asset.statusEvents].sort((a, b) => a.at.localeCompare(b.at));
  const first = events[0];
  const last = events.at(-1);

  if (first && last && first !== last) {
    const span = spanBetween(first.at, last.at);
    const from = longDate(first.at);
    const to = longDate(last.at);
    if (span && from && to) {
      notes.push({
        text: `This record spans ${span} on the register — ${first.code.toLowerCase()} on ${from}, and the status above recorded on ${to}.`,
      });
    }
  } else if (first) {
    const from = longDate(first.at);
    if (from) {
      notes.push({
        text: `One dated event accompanies this record: ${first.code.toLowerCase()} on ${from}. Nothing else on it is dated.`,
      });
    }
  }

  /*
   * THE CORRESPONDENCE IS THE MISSING HALF, AND SAYING SO IS NOT PLUMBING TALK.
   * A reader asking why a mark was abandoned wants the office action, and no
   * index publishes one — what USPTO exposes to a search is the case's status
   * and dates, and the letters are documents in the file. That is a fact about
   * the register, which is exactly what this panel is for, and it is the
   * difference between "Bird cannot find it" and "it is not in this kind of
   * record".
   */
  if (
    isUsTrademark(asset, register) &&
    (asset.status === "abandoned" || asset.status === "pending")
  ) {
    notes.push({
      text: "A register search returns a case's status, dates and classifications. What the Office actually asked, and what came back, is above — read from the register's own file for this serial number.",
    });
  }

  return notes;
}

/**
 * The caveats. NEVER EMPTY — the same rule `PortfolioReading.limits` follows,
 * and for the same reason: the caveat is what keeps a general explanation from
 * reading as a finding about this particular record.
 */
function limitsFor(asset: IpAsset, basis: StatusExplanation["basis"]): string[] {
  const limits: string[] = [];

  if (basis === "code-range") {
    limits.push(
      "This explains the group of statuses this record's code belongs to, not that exact code. The register documents the group; Bird has no entry for the individual code.",
    );
  }
  if (basis === "status") {
    limits.push(
      "This explains what the status means in general. The register's own code for this record was not carried through with it, so the explanation is keyed on the status Bird normalized it to rather than on the code the register set.",
    );
  }

  limits.push(
    "It describes the register's procedure. Where the file was reached, Bird has the register's own record of what happened and when — never the correspondence itself, the evidence, or the reasoning behind any refusal.",
  );
  limits.push(
    "It is not advice about this mark and does not say whether anything here would succeed. Deadlines run on the register's own dates, which may differ from the ones shown above.",
  );

  if (asset.status === "abandoned" || asset.status === "cancelled" || asset.status === "expired") {
    limits.push(
      "A right that is off the register can still matter. Rights that were never registered do not appear in a register search at all, and this record says nothing about them.",
    );
  }

  return limits;
}

/**
 * The whole explanation for one record, at one instant.
 *
 * `now` is an argument for the reason `display.ts` states: every window below
 * is asserted at a fixed instant rather than observed, so a deadline that has
 * closed can be tested rather than waited for.
 */
export function explainStatus(asset: IpAsset, now: Date): StatusExplanation {
  const native = asset.nativeStatuses[0];
  const { note, basis } = noteFor(asset, native?.code, native?.register);

  const routes = note.routes.map((spec) => ({
    title: spec.title,
    detail: spec.detail,
    authority: spec.authority,
    window: spec.window ? resolveWindow(spec.window, asset, now) : undefined,
  }));

  return {
    headline: native?.value ?? statusWord(asset.status, asset.type),
    lead: note.lead ?? note.meaning[0] ?? statusWord(asset.status, asset.type),
    meaning: note.lead ? note.meaning : note.meaning.slice(1),
    course: courseFor(asset, native?.register),
    routes,
    limits: limitsFor(asset, basis),
    basis,
    code: basis === "status" ? undefined : native?.code,
  };
}

/** The plainest word for a status, for a record whose register published none. */
function statusWord(status: AssetStatus, type: AssetType): string {
  if (status === "unknown") return "Status not resolved";
  if (status === "granted") return type === "patent" ? "Granted" : "Registered";
  return status.charAt(0).toUpperCase() + status.slice(1);
}
