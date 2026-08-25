/**
 * Tests the USPTO mapping against responses captured from the live API.
 *
 * Fixtures are real: an idealised hand-written payload would agree with
 * whatever the mapper happens to do. These carry the awkward cases the register
 * actually produces — a PCT application with neither a patent nor a publication
 * number, and one company recorded under two spellings.
 */
import { describe, expect, it } from "vitest";
import assignmentFixture from "./__fixtures__/uspto-patent-assignment.json";
import searchFixture from "./__fixtures__/uspto-patent-search.json";
import type { OdpAssignmentResponse, OdpSearchResponse } from "./uspto-patents";
import {
  TITLE_FIELD,
  UNCHECKED_ASSET_TYPES,
  asPhraseValue,
  groupApplicants,
  isLiveEntityId,
  liveEntityId,
  toAssignmentEvents,
  toCandidates,
  patentKindOf,
  toSourceRecords,
  titleQuery,
} from "./uspto-patents";
import { canonicalize } from "../canonicalize";
import { dedupKey, normalizeOwnerName, normalizeStatus } from "../normalize";
import { computeMetrics } from "../quantify";

const search = searchFixture as OdpSearchResponse;
const assignment = assignmentFixture as OdpAssignmentResponse;
const RETRIEVED = "2026-08-20T10:00:00.000Z";
const ENTITY = "usp:halcyon tech";

const mapped = toSourceRecords(search, ENTITY, RETRIEVED);

describe("mapping live patent records", () => {
  it("maps every fixture row without dropping any", () => {
    expect(mapped.records).toHaveLength(search.patentFileWrapperDataBag!.length);
    expect(mapped.skipped).toBe(0);
  });

  it("marks live records as not demo", () => {
    // The whole provenance model rests on this being right.
    expect(mapped.records.every((r) => r.isDemo === false)).toBe(true);
  });

  it("uses the patent number as the identifier once granted", () => {
    const granted = mapped.records.find((r) => r.registrationDate);
    expect(granted).toBeDefined();
    expect(granted!.publicationNumber).toMatch(/^\d+$/);
    expect(normalizeStatus(granted!.nativeStatus)).toBe("granted");
  });

  it("falls back to the pre-grant publication before grant", () => {
    const pending = mapped.records.find((r) => r.publicationNumber?.startsWith("US20"));
    expect(pending).toBeDefined();
    expect(pending!.registrationDate).toBeUndefined();
  });

  /**
   * A PCT application can have no patent number and no publication number. The
   * dedup key must then fall back to the application number rather than
   * producing an empty identifier that would collide with every other such row.
   */
  it("handles a record with neither a patent nor a publication number", () => {
    const bare = mapped.records.find((r) => !r.publicationNumber);
    expect(bare).toBeDefined();
    expect(bare!.applicationNumber).toBeTruthy();

    const key = dedupKey({
      assetType: "patent",
      jurisdiction: bare!.nativeJurisdiction,
      registrationNumber: bare!.registrationNumber,
      publicationNumber: bare!.publicationNumber,
      applicationNumber: bare!.applicationNumber,
    });
    expect(key.identifier).toBe(bare!.applicationNumber);
    expect(key.assetId).not.toMatch(/-$/);
  });

  it("links to the real application, not a generic search page", () => {
    for (const record of mapped.records) {
      expect(record.url).toContain(record.applicationNumber!);
      expect(record.url).toMatch(/^https:\/\/patentcenter\.uspto\.gov\//);
    }
  });

  it("records a priority date only when it genuinely precedes the filing date", () => {
    for (const record of mapped.records) {
      if (record.priorityDate) expect(record.priorityDate < record.filingDate!).toBe(true);
    }
  });

  it("skips a row missing an essential field rather than inventing one", () => {
    const result = toSourceRecords(
      {
        patentFileWrapperDataBag: [
          { applicationNumberText: "1", applicationMetaData: { inventionTitle: "No applicant" } },
          { applicationMetaData: { inventionTitle: "No number", firstApplicantName: "X" } },
          {
            applicationNumberText: "3",
            applicationMetaData: {
              inventionTitle: "No filing date",
              firstApplicantName: "X",
            },
          },
        ],
      },
      ENTITY,
      RETRIEVED,
    );
    expect(result.records).toHaveLength(0);
    expect(result.skipped).toBe(3);
  });

  it("tolerates an empty response", () => {
    expect(toSourceRecords({}, ENTITY, RETRIEVED)).toEqual({ records: [], skipped: 0 });
  });
});

describe("applicant grouping — owner normalization on real data", () => {
  const groups = groupApplicants(search);

  it("collapses the register's own spelling variants onto one owner", () => {
    // The fixture really does contain "Halcyon Tech, Inc." and "HALCYON TECH, INC.".
    const facet = search.facets!["applicationMetaData.firstApplicantName"]!;
    expect(facet.length).toBeGreaterThan(1);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.variants.length).toBeGreaterThan(1);
    expect(groups[0]!.key).toBe(normalizeOwnerName(groups[0]!.displayName));
  });

  it("sums the application counts across variants", () => {
    const facet = search.facets!["applicationMetaData.firstApplicantName"]!;
    const total = facet.reduce((sum, entry) => sum + (entry.count ?? 0), 0);
    expect(groups[0]!.applications).toBe(total);
  });

  it("keeps genuinely different companies apart", () => {
    const separate = groupApplicants({
      facets: {
        "applicationMetaData.firstApplicantName": [
          { value: "Halcyon Tech, Inc.", count: 21 },
          { value: "HALCYON TECH, INC.", count: 3 },
          { value: "Halcyon Energy Systems, LLC", count: 5 },
          { value: "Halcyon Consulting, LLC", count: 4 },
        ],
      },
    });
    expect(separate).toHaveLength(3);
    expect(separate[0]!.applications).toBe(24);
  });

  it("ignores empty or zero-count facet entries", () => {
    expect(
      groupApplicants({
        facets: {
          "applicationMetaData.firstApplicantName": [
            { value: "  ", count: 5 },
            { value: "Real Co", count: 0 },
            { value: "Real Co", count: 2 },
          ],
        },
      }),
    ).toHaveLength(1);
  });
});

describe("candidates from applicants", () => {
  const candidates = toCandidates(groupApplicants(search), "Halcyon Tech");

  it("namespaces live entity ids so they cannot collide with seeded ones", () => {
    for (const candidate of candidates) {
      expect(isLiveEntityId(candidate.entityId)).toBe(true);
      expect(candidate.entityId).toBe(liveEntityId(candidate.title));
    }
  });

  it("states why the candidate matched and how many records back it", () => {
    const [first] = candidates;
    expect(first!.matchReason).toMatch(/USPTO register/);
    expect(first!.recordHint).toMatch(/US patent application/);
    expect(first!.matchStrength).toBe("high");
  });

  it("surfaces the spelling variants as aliases so the variance is visible", () => {
    expect(candidates[0]!.aliases.length).toBeGreaterThan(1);
  });
});

describe("mapping recorded assignments", () => {
  const events = toAssignmentEvents("30039335", assignment);

  it("maps a real conveyance", () => {
    expect(events.length).toBeGreaterThan(0);
    const [event] = events;
    expect(event!.reelFrame).toMatch(/^\d+\/\d+$/);
    expect(event!.assignorName).toBeTruthy();
    expect(event!.assigneeName).toBeTruthy();
    expect(event!.conveyance).toBeTruthy();
    expect(event!.recordedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(event!.appliesToIdentifiers).toEqual(["30039335"]);
  });

  it("derives the event id from the register's own reel/frame key", () => {
    // A synthetic id could collide across applications and inflate the
    // assignment-event count.
    expect(events[0]!.id).toContain(events[0]!.reelFrame!.replace("/", "-"));
  });

  it("drops an entry missing a party or the reel/frame key", () => {
    expect(
      toAssignmentEvents("1", {
        patentFileWrapperDataBag: [
          {
            assignmentBag: [
              { conveyanceText: "ASSIGNMENT", assignmentRecordedDate: "2024-01-01" },
              { reelAndFrameNumber: "1/1", assignorBag: [{ assignorName: "A" }] },
            ],
          },
        ],
      }),
    ).toEqual([]);
  });

  it("tolerates an empty response", () => {
    expect(toAssignmentEvents("1", {})).toEqual([]);
  });
});

describe("live records through the existing pipeline", () => {
  /**
   * The point of the port design: live rows must reconcile through exactly the
   * same canonicalization and quantification as seeded ones, with no special
   * casing.
   */
  const result = canonicalize({
    sourceRecords: mapped.records,
    owners: [],
    assignments: toAssignmentEvents("30039335", assignment),
  });

  it("produces one canonical asset per application", () => {
    expect(result.assets).toHaveLength(mapped.records.length);
    expect(result.deduplicatedRecords).toBe(0);
  });

  it("gives every asset a unique, non-empty id", () => {
    const ids = result.assets.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).not.toMatch(/-$/);
  });

  it("marks the whole collection live, not demo", () => {
    expect(result.assets.every((a) => a.isDemo === false)).toBe(true);
  });

  it("reconciles: type and status totals split back to the asset total", () => {
    const metrics = computeMetrics(result.assets, {
      sourceRecords: mapped.records.length,
      deduplicatedRecords: result.deduplicatedRecords,
    });
    expect(metrics.trademarks + metrics.patents).toBe(metrics.identifiableAssets);
    expect(metrics.active + metrics.pending + metrics.inactive).toBe(metrics.identifiableAssets);
    expect(metrics.patents).toBe(result.assets.length);
    expect(metrics.trademarks).toBe(0);
  });

  it("has no unknown-status asset, which would be reported as a dead right", () => {
    for (const asset of result.assets) expect(asset.status).not.toBe("unknown");
  });
});

describe("what the adapter does not search", () => {
  it("declares trademarks unchecked, so a zero is never shown as a count", () => {
    // USPTO has no owner-name trademark search. If this ever silently empties,
    // a live profile headlines "Trademarks 0" for a register nobody queried.
    expect(UNCHECKED_ASSET_TYPES).toContain("trademark");
  });

  it("does not declare patents unchecked — those really are searched", () => {
    expect(UNCHECKED_ASSET_TYPES).not.toContain("patent");
  });

  it("never emits a trademark record", () => {
    expect(mapped.records.every((r) => r.assetType === "patent")).toBe(true);
  });
});

describe("the title query", () => {
  /*
   * A PHRASE, NEVER LOOSE WORDS. "secure communication" as bare terms matches
   * any title carrying either word, which is most of the register — the same
   * failure `matchTerm` paid for once and the EUIPO term is quoted against.
   */
  it("asks the title field for a phrase", () => {
    expect(titleQuery("secure communication")).toBe(`${TITLE_FIELD}:"secure communication"`);
  });

  /*
   * A quote or a backslash inside the value would end the phrase early and
   * leave the rest of the term as loose query syntax — an input that changes
   * what field is searched rather than what is searched for.
   */
  it("cannot be escaped out of by a quote or a backslash", () => {
    expect(asPhraseValue('iPod" OR x:')).toBe('"iPod  OR x:"');
    expect(asPhraseValue("back\\slash")).toBe('"back slash"');
  });
});

describe("patentKindOf", () => {
  /*
   * Series 29 is the one code that identifies itself. USPTO assigns it to
   * design applications, so "only the design patents" is answerable from an
   * application number prop already stores — no extra field, no extra request,
   * and nothing behind a key that cannot be tested here.
   */
  it("reads a design application from its series code", () => {
    expect(patentKindOf({ applicationNumber: "29123456" })).toBe("design");
    expect(patentKindOf({ applicationNumber: "29/123,456" })).toBe("design");
  });

  it("reads design and plant off a granted number", () => {
    expect(patentKindOf({ publicationNumber: "D1023456" })).toBe("design");
    expect(patentKindOf({ publicationNumber: "PP34567" })).toBe("plant");
  });

  it("calls an all-numeric grant utility", () => {
    expect(patentKindOf({ applicationNumber: "18123456", publicationNumber: "12664279" })).toBe(
      "utility",
    );
  });

  /*
   * UNDEFINED IS A REAL ANSWER. An application that has not granted carries no
   * grant number, and a non-29 series says utility rather than proving it.
   * Guessing here would file records under a kind nobody asked for, which is
   * the same class of error as bucketing an unknown status as dead.
   */
  it("claims nothing about an unpublished application outside series 29", () => {
    expect(patentKindOf({ applicationNumber: "18123456" })).toBeUndefined();
    expect(patentKindOf({})).toBeUndefined();
  });

  /*
   * `toSourceRecords` puts the GRANT number in this slot when there is one and
   * the pre-grant publication when there is not, so the two cannot be told
   * apart downstream — and they do not need to be. A design application is not
   * published before grant and a granted design is numbered `D…`, so an
   * all-numeric value in that slot means the record is not a design either way.
   */
  it("reads an all-numeric pre-grant publication the same way, and is right to", () => {
    expect(patentKindOf({ applicationNumber: "17999999", publicationNumber: "20250123456" })).toBe(
      "utility",
    );
  });

  it("does not read a foreign two-letter prefix as a design patent", () => {
    expect(patentKindOf({ publicationNumber: "DE102004" })).toBeUndefined();
  });

  it("agrees with the captured fixture, which is all utility", () => {
    for (const record of mapped.records) {
      expect(patentKindOf(record)).not.toBe("design");
    }
  });
});

describe("what a record page may conclude", () => {
  /*
   * THE ORDER OF CONCLUSIONS IS THE SAFETY, and it is worth pinning as prose
   * because the code that enforces it is I/O and cannot be run here. A page
   * telling somebody a real filing does not exist is the one outcome this
   * lookup spends a second request to avoid, so `absent` is claimed only when
   * a request COMPLETED and found nothing — a 404 from the direct route is not
   * enough on its own, because that is also what a route that does not exist
   * returns.
   */
  it("validates the number before spending a request on it", async () => {
    const { lookupPatentApplication } = await import("./uspto-patents.server");
    const at = "2026-08-25T00:00:00.000Z";

    // Too short, too long, and not a number at all. Each can only ever 400.
    expect(await lookupPatentApplication("123", at)).toEqual({ outcome: "absent" });
    expect(await lookupPatentApplication("1234567890", at)).toEqual({ outcome: "absent" });
    expect(await lookupPatentApplication("not-a-number", at)).toEqual({ outcome: "absent" });
  });

  it("reports a keyless deployment as not-configured, never as absent", async () => {
    // The sandbox has no `USPTO_ODP_API_KEY`, which is the case this asserts:
    // the register was never asked, and saying "no such application" about a
    // search that never ran is § Live sources rule 6 at its most damaging.
    const { lookupPatentApplication } = await import("./uspto-patents.server");
    expect(await lookupPatentApplication("19646242", "2026-08-25T00:00:00.000Z")).toEqual({
      outcome: "not-configured",
    });
  });
});
