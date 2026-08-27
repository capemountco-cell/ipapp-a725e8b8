/**
 * The explanation is the one panel in Bird whose sentences are AUTHORED rather
 * than retrieved, so what has to be pinned is different from everywhere else:
 * not that a number reconciles, but that the prose stays inside the boundary
 * § Out of scope draws.
 *
 * Three families of test, and the second and third are the ones that matter.
 *
 * 1. The keying works — a code beats its range, a range beats a status, and
 *    each says which one it took.
 * 2. Every deadline is arithmetic anyone can redo, including the awkward cases
 *    that produce a confident wrong date: a window measured off the end of a
 *    long month, and one that closed years ago.
 * 3. NOTHING IN THE TABLES ADVISES. The whole surface is scanned for the
 *    vocabulary of recommendation and of the scores this product refuses to
 *    compute, so a sentence added later in good faith cannot slip past a
 *    reviewer's eye the way copy does.
 */
import { describe, expect, it } from "vitest";
import type { AssetStatus, AssetType, IpAsset, RegisterId, StatusEvent } from "@/domain/types";
import { explainStatus, longDate, spanBetween, windowChip } from "./status-explanation";

const asset = (over: Partial<IpAsset> = {}): IpAsset => ({
  id: "a-1",
  entityId: "e",
  type: "trademark",
  title: "V",
  status: "abandoned",
  statusBucket: "inactive",
  nativeStatuses: [
    { register: "uspto-tsdr", value: "Abandoned — Failure to Respond", code: "602" },
  ],
  jurisdiction: "United States",
  recordedOwnerId: "own-a",
  assertedOwnerIds: ["own-a"],
  originalOwnerId: undefined,
  applicationNumber: "88867949",
  authoritativeIdentifier: "88867949",
  filingDate: "2020-04-10",
  filingYear: 2020,
  relatedAssetIds: [],
  confidence: "medium",
  lastVerifiedAt: "2026-08-27T10:00:00.000Z",
  sourceRecordIds: ["r1"],
  assignmentIds: [],
  statusEvents: [
    {
      id: "e1",
      at: "2020-04-10",
      code: "APPLICATION FILED",
      description: "Application entered the United States register.",
    },
    {
      id: "e2",
      at: "2021-08-30",
      code: "Abandoned — Failure to Respond",
      description: "Status change recorded by uspto-tsdr.",
      resolvedStatus: "abandoned",
    },
  ] satisfies StatusEvent[],
  discrepancyIds: [],
  hasOwnershipConflict: false,
  isDemo: false,
  ...over,
});

const NOW = new Date("2026-08-27T12:00:00.000Z");

/** Every sentence the panel can render, for the scans below. */
const allProse = (a: IpAsset): string => {
  const e = explainStatus(a, NOW);
  return [
    e.headline,
    e.lead,
    ...e.meaning,
    ...e.course.map((c) => c.text),
    ...e.routes.flatMap((r) => [
      r.title,
      r.detail,
      r.authority,
      r.window?.anchorName ?? "",
      r.window?.proxyNote ?? "",
    ]),
    ...e.limits,
  ].join("\n");
};

/** One record of every shape the tables can be reached through. */
const EVERY_SHAPE: IpAsset[] = [
  ...Object.keys({
    "601": 0,
    "602": 0,
    "604": 0,
    "606": 0,
    "622": 0,
    "630": 0,
    "640": 0,
    "641": 0,
    "654": 0,
    "661": 0,
    "680": 0,
    "681": 0,
    "686": 0,
    "688": 0,
    "689": 0,
    "690": 0,
    "692": 0,
    "693": 0,
    "694": 0,
    "700": 0,
    "701": 0,
    "702": 0,
    "710": 0,
    "711": 0,
    "733": 0,
    "783": 0,
    "800": 0,
    "900": 0,
    // Unmapped codes that fall to each documented range.
    "612": 0,
    "645": 0,
    "684": 0,
    "705": 0,
    "714": 0,
    "725": 0,
    "760": 0,
  }).map((code) =>
    asset({ nativeStatuses: [{ register: "uspto-tsdr", value: `USPTO ${code}`, code }] }),
  ),
  // And every normalized status, on each register family, with no code at all.
  ...(
    [
      "registered",
      "granted",
      "allowed",
      "pending",
      "abandoned",
      "expired",
      "cancelled",
      "unknown",
    ] satisfies AssetStatus[]
  ).flatMap((status) =>
    (
      [
        ["trademark", "uspto-tsdr"],
        ["patent", "uspto-patent-center"],
        ["trademark", "euipo-esearch"],
      ] satisfies Array<[AssetType, RegisterId]>
    ).map(([type, register]) =>
      asset({
        type,
        status,
        registrationDate: "2018-03-21",
        nativeStatuses: [{ register, value: status }],
      }),
    ),
  ),
];

describe("how the explanation is keyed", () => {
  it("uses the register's own code when it has an entry for it", () => {
    const e = explainStatus(asset(), NOW);
    expect(e.basis).toBe("code");
    expect(e.code).toBe("602");
    expect(e.meaning.join(" ")).toContain("office action");
  });

  it("falls to the documented range for a code it has no entry for, and says so", () => {
    const e = explainStatus(
      asset({ nativeStatuses: [{ register: "uspto-tsdr", value: "USPTO 612", code: "612" }] }),
      NOW,
    );
    expect(e.basis).toBe("code-range");
    expect(e.limits.join(" ")).toContain("not that exact code");
  });

  it("falls to the normalized status when no code came through, and says so", () => {
    const e = explainStatus(
      asset({ nativeStatuses: [{ register: "uspto-tsdr", value: "Abandoned" }] }),
      NOW,
    );
    expect(e.basis).toBe("status");
    expect(e.code).toBeUndefined();
    expect(e.limits.join(" ")).toContain("keyed on the status");
  });

  it("reads a patent by its normalized status, never through the trademark table", () => {
    const e = explainStatus(
      asset({
        type: "patent",
        status: "abandoned",
        // A patent record carrying a string that happens to look like a
        // trademark code must not be explained as one.
        nativeStatuses: [{ register: "uspto-patent-center", value: "Abandoned", code: "602" }],
      }),
      NOW,
    );
    expect(e.basis).toBe("status");
    expect(e.routes.map((r) => r.authority)).toContain("37 CFR 1.137");
  });

  it("reads an EU mark against the EU register's own procedure", () => {
    const e = explainStatus(
      asset({
        status: "registered",
        nativeStatuses: [{ register: "euipo-esearch", value: "Registered", code: "REGISTERED" }],
      }),
      NOW,
    );
    expect([e.lead, ...e.meaning].join(" ")).toContain("member states");
    expect(e.routes.map((r) => r.authority)).toContain("Article 53 EUTMR");
  });
});

describe("the deadlines", () => {
  it("measures revival from the recorded abandonment and names the stand-in", () => {
    const revive = explainStatus(asset(), NOW).routes.find((r) => r.authority === "37 CFR 2.66");
    expect(revive?.window?.measuredFrom).toBe("2021-08-30");
    expect(revive?.window?.closesOn).toBe("2021-10-30");
    expect(revive?.window?.state).toBe("closed");
    expect(revive?.window?.anchorName).toContain("notice of abandonment");
    expect(revive?.window?.proxyNote, "a stand-in anchor has to say it is one").toContain(
      "not the same date",
    );
  });

  it("clamps to the end of a short month rather than rolling into the next one", () => {
    const e = explainStatus(
      asset({
        statusEvents: [
          {
            id: "e1",
            at: "2026-08-31",
            code: "Abandoned — Failure to Respond",
            description: "",
          },
        ],
      }),
      NOW,
    );
    // 31 August plus two months is 31 October, but a window opened on 31
    // December would otherwise land in March.
    expect(e.routes[0]?.window?.closesOn).toBe("2026-10-31");

    const december = explainStatus(
      asset({
        statusEvents: [
          { id: "e1", at: "2026-12-31", code: "Abandoned — Failure to Respond", description: "" },
        ],
      }),
      NOW,
    );
    expect(december.routes[0]?.window?.closesOn).toBe("2027-02-28");
  });

  it("reports a window that is still open as open", () => {
    const e = explainStatus(
      asset({
        statusEvents: [
          { id: "e1", at: "2026-08-01", code: "Abandoned — Failure to Respond", description: "" },
        ],
      }),
      NOW,
    );
    expect(e.routes[0]?.window?.state).toBe("open");
  });

  it("puts the first maintenance filing five to six years after registration", () => {
    const e = explainStatus(
      asset({
        status: "registered",
        registrationDate: "2024-06-15",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Registered", code: "700" }],
        statusEvents: [],
      }),
      NOW,
    );
    const section8 = e.routes.find((r) => r.authority === "15 U.S.C. §1058");
    expect(section8?.window?.opensOn).toBe("2029-06-15");
    expect(section8?.window?.closesOn).toBe("2030-06-15");
    expect(section8?.window?.graceEndsOn).toBe("2030-12-15");
    expect(section8?.window?.state).toBe("not-yet");
  });

  it("rolls a repeating window forward to the term the registration is actually in", () => {
    const e = explainStatus(
      asset({
        status: "registered",
        registrationDate: "1998-02-10",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Renewed Post Reg.", code: "800" }],
        statusEvents: [],
      }),
      NOW,
    );
    const renewal = e.routes.find((r) => r.authority === "15 U.S.C. §1058, §1059");
    // 1998 + 9 and + 10 years is a window that closed in 2008. The one this
    // registration is actually in opens in 2027.
    expect(renewal?.window?.opensOn).toBe("2027-02-10");
    expect(renewal?.window?.closesOn).toBe("2028-02-10");
    expect(renewal?.window?.graceEndsOn).toBe("2028-08-10");
    expect(renewal?.window?.state).toBe("not-yet");
  });

  it("does not offer a route out of a state the record is not in", () => {
    // "The register does not reinstate this" is a fact about a cancelled
    // registration and reads as a dead end printed on a live one.
    const live = explainStatus(
      asset({
        status: "registered",
        registrationDate: "2024-05-28",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Registered", code: "700" }],
        statusEvents: [],
      }),
      NOW,
    );
    expect(live.routes.map((r) => r.authority)).not.toContain("TMEP 1604.04, 1606");

    const cancelled = explainStatus(
      asset({
        status: "cancelled",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Cancelled — Section 8", code: "710" }],
      }),
      NOW,
    );
    expect(cancelled.routes.map((r) => r.authority)).toContain("TMEP 1604.04, 1606");
  });

  it("omits a window rather than inventing an anchor the record does not carry", () => {
    const e = explainStatus(
      asset({
        status: "registered",
        registrationDate: undefined,
        nativeStatuses: [{ register: "uspto-tsdr", value: "Registered", code: "700" }],
        statusEvents: [],
      }),
      NOW,
    );
    expect(e.routes.find((r) => r.authority === "15 U.S.C. §1058")?.window).toBeUndefined();
  });
});

describe("what this record's own dates add", () => {
  it("states the span the event list leaves a reader to work out", () => {
    const e = explainStatus(asset(), NOW);
    expect(e.course[0]?.text).toContain("1 year, 4 months");
  });

  it("does not claim which action went unanswered — only the file can say", () => {
    /*
     * A `602` says a period ran out and cannot say WHICH one. On serial
     * 88867949 the applicant answered the first office action and it was the
     * FINAL refusal that lapsed, so "nobody replied" was false on the very
     * record this panel was built for.
     */
    const e = explainStatus(asset(), NOW);
    const prose = [e.lead, ...e.meaning].join(" ");
    expect(prose).not.toMatch(/nobody replied|no response was (ever )?filed|never replied/i);
    expect(e.lead).toBe("This ended on a deadline, not on a decision.");
  });

  it("does not claim a span for a record with one dated event", () => {
    const e = explainStatus(asset({ statusEvents: [] }), NOW);
    expect(e.course.some((c) => c.text.includes("spans"))).toBe(false);
  });
});

describe("the boundary § Out of scope draws", () => {
  it("never advises, on any record shape", () => {
    /*
     * A LEXICON MISSES A PHRASING AND THIS ONE IS DELIBERATELY BLUNT ABOUT IT.
     * The guard is not "no sentence advises" — that is not decidable — it is
     * that the specific constructions which turn a description of procedure
     * into a recommendation stay out. Every one of these reads naturally in a
     * paragraph about a deadline, which is exactly why the table needs a
     * mechanical check rather than a careful author.
     */
    const advice =
      /\b(you should|we recommend|you (?:can|could|may want to|will want to|need to|must) (?:file|petition|apply|revive|renew)|it is advisable|your best|we suggest|be sure to|make sure to|don'?t forget)\b/i;
    for (const record of EVERY_SHAPE) {
      const prose = allProse(record);
      expect(advice.test(prose), `advice in: ${prose.slice(0, 200)}`).toBe(false);
    }
  });

  it("computes none of the scores this product refuses to compute", () => {
    const forbidden =
      /\b(registrab|likelihood of confusion|infringe|valuation|worth \$|portfolio strength|legal risk|strong mark|weak mark|your chances|likely to succeed)/i;
    for (const record of EVERY_SHAPE) {
      const prose = allProse(record);
      expect(forbidden.test(prose), `out of scope in: ${prose.slice(0, 200)}`).toBe(false);
    }
  });

  it("does not print the lead again as its own first paragraph", () => {
    /*
     * A LEAD THAT RESTATES THE PARAGRAPH UNDER IT IS ONE FACT SAID TWICE —
     * the profile header's duplicate-name defect, arriving in a panel whose
     * whole point is that the reader can stop after one sentence. Caught
     * mechanically because it reads perfectly well in isolation: it is only
     * wrong beside the sentence it repeats, which is exactly what an author
     * editing one entry cannot see.
     */
    const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]{4,}/g) ?? []);
    for (const record of EVERY_SHAPE) {
      const e = explainStatus(record, NOW);
      const first = e.meaning[0];
      if (!first) continue;
      const lead = words(e.lead);
      const shared = [...lead].filter((w) => words(first).has(w)).length;
      expect(
        shared / Math.max(1, lead.size),
        `the lead restates its own first paragraph on "${e.headline}": ${e.lead}`,
        // 0.7 rather than 0.5: a lead is a dozen words, so a handful of
        // shared nouns spikes the fraction on sentences that say genuinely
        // different things. What has to be caught is a RESTATEMENT.
      ).toBeLessThanOrEqual(0.7);
    }
  });

  it("never leaves the caveats empty", () => {
    for (const record of EVERY_SHAPE) {
      expect(explainStatus(record, NOW).limits.length).toBeGreaterThan(0);
    }
  });

  it("cites a rule beside every route, and states the meaning of every state", () => {
    for (const record of EVERY_SHAPE) {
      const e = explainStatus(record, NOW);
      /*
       * THE LEAD IS WHAT MUST NEVER BE EMPTY, not `meaning`. A one-paragraph
       * explanation is a lead with nothing more to say, and forcing a second
       * paragraph to satisfy a count is how filler gets written.
       */
      expect(e.lead, `no lead for ${e.headline}`).toBeTruthy();
      expect(e.meaning, `the lead is repeated below itself on ${e.headline}`).not.toContain(e.lead);
      for (const route of e.routes) {
        expect(route.authority, `unsourced route: ${route.title}`).toMatch(
          /(CFR|U\.S\.C\.|TMEP|EUTMR)/,
        );
      }
    }
  });

  /*
   * AND IT DOES NOT SHOUT AT THE READER.
   *
   * This codebase writes its COMMENTS in capitals on purpose, and the first
   * draft of these tables carried the habit straight onto a customer's screen:
   * "ABANDONMENT HERE IS THE CLOCK RUNNING OUT, NOT A DECISION" set in a panel
   * where every other sentence in Bird is sentence case. Emphasis belongs in
   * the word order, and a shouted line in the middle of a calm page reads as
   * the product losing its composure about somebody's trademark.
   */
  it("does not shout", () => {
    const allowed = new Set(["USPTO", "TMEP", "EUTMR", "EUIPO", "CFR"]);
    for (const record of EVERY_SHAPE) {
      for (const word of allProse(record).match(/\b[A-Z]{4,}\b/g) ?? []) {
        expect(allowed.has(word), `shouted: ${word}`).toBe(true);
      }
    }
  });

  it("keeps Bird's own plumbing off the panel", () => {
    // § What a reader is never told, arriving at an authored panel: nothing
    // here may mention a credential, a vendor, or a model.
    const plumbing = /\b(api key|credential|not configured|this deployment|a model|AI|LLM)\b/i;
    for (const record of EVERY_SHAPE) {
      expect(plumbing.test(allProse(record))).toBe(false);
    }
  });
});

describe("the window as a chip", () => {
  /*
   * The chip answers "can I still do this?" before the paragraph under it is
   * read — the fact that used to be the fourth line of one.
   */
  const chipFor = (status: string, code: string, over = {}) =>
    explainStatus(
      asset({
        status,
        nativeStatuses: [{ register: "uspto-tsdr", value: status, code }],
        ...over,
      } as never),
      NOW,
    )
      .routes.map((r) => (r.window ? windowChip(r.window) : undefined))
      .filter(Boolean);

  it("says Closed on a window that has passed, without weight", () => {
    const [chip] = chipFor("abandoned", "602");
    expect(chip).toEqual({ label: "Closed", live: false });
  });

  it("carries the YEAR on a window still ahead, because a word says nothing", () => {
    const chips = chipFor("registered", "700", {
      registrationDate: "2024-05-28",
      statusEvents: [],
    });
    expect(chips[0]).toEqual({ label: "2029", live: false });
  });

  it("keeps a future window out of the closed treatment", () => {
    /*
     * A maintenance filing due in 2029 is a real obligation on a live
     * registration. `live` is false on it — the chip is outlined rather than
     * filled — and the row must not therefore dim its title, which would read
     * as "unavailable" on the one route that is anything but.
     */
    const e = explainStatus(
      asset({
        status: "registered",
        registrationDate: "2024-05-28",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Registered", code: "700" }],
        statusEvents: [],
      }),
      NOW,
    );
    const upcoming = e.routes.find((r) => r.window)?.window;
    expect(upcoming?.state).toBe("not-yet");
    expect(windowChip(upcoming!).live).toBe(false);
  });

  it("only a live window is drawn with weight", () => {
    const now = new Date("2026-09-15T00:00:00.000Z");
    const open = explainStatus(
      asset({
        statusEvents: [
          { id: "e", at: "2026-09-01", code: "Abandoned — Failure to Respond", description: "" },
        ],
      }),
      now,
    );
    const chip = windowChip(open.routes[0]!.window!);
    expect(chip).toEqual({ label: "Open", live: true });
  });
});

describe("formatting", () => {
  it("writes a date the way a citation does", () => {
    expect(longDate("2021-08-30")).toBe("30 August 2021");
    expect(longDate(undefined)).toBeUndefined();
    expect(longDate("not a date")).toBeUndefined();
  });

  it("measures a span without claiming a precision it has not got", () => {
    expect(spanBetween("2020-04-10", "2021-08-30")).toBe("1 year, 4 months");
    expect(spanBetween("2020-04-10", "2020-04-25")).toBe("15 days");
    expect(spanBetween("2020-04-10", "2022-04-10")).toBe("2 years");
    expect(spanBetween("2021-08-30", "2020-04-10")).toBeUndefined();
  });
});
