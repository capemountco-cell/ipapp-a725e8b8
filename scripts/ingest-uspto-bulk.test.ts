/**
 * The pure halves of the bulk ingest, against XML shaped exactly as USPTO's
 * annual file ships it.
 *
 * The fragments below were taken from `apc18840407-20251231-45.zip` — real
 * records, same rule as `src/services/live/__fixtures__`. The 7-Eleven ones are
 * kept deliberately: they are the marks whose absence made a knock-off score
 * against a border and nothing else, so a parse that stopped returning them
 * would be a regression with a name.
 */
import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  designRow,
  editionOf,
  flag,
  parseCaseFile,
  selectPartitions,
  usptoDate,
} from "./ingest-uspto-bulk";

/** A design-classified record, trimmed to the elements the spine reads. */
const SEVEN_ELEVEN = `
  <serial-number>85334584</serial-number>
  <registration-number>4159074</registration-number>
  <case-file-header>
    <filing-date>20110531</filing-date>
    <registration-date>20120619</registration-date>
    <status-code>800</status-code>
    <mark-identification></mark-identification>
    <mark-drawing-code>2000</mark-drawing-code>
  </case-file-header>
  <classifications>
    <classification>
      <international-code>004</international-code>
      <status-code>6</status-code>
    </classification>
  </classifications>
  <case-file-owners>
    <case-file-owner>
      <party-name>7-ELEVEN, INC.</party-name>
    </case-file-owner>
  </case-file-owners>
  <design-searches>
    <design-search><code>260728</code></design-search>
    <design-search><code>261701</code></design-search>
    <design-search><code>261706</code></design-search>
  </design-searches>`;

/** The ordinary case: a mark with no design classification at all. */
const WORD_ONLY = `
  <serial-number>85320000</serial-number>
  <case-file-header>
    <status-code>700</status-code>
    <mark-identification>PLAIN WORDMARK</mark-identification>
  </case-file-header>
  <classifications>
    <classification><international-code>035</international-code></classification>
  </classifications>`;

describe("parseCaseFile", () => {
  it("reads every field of a design-classified record", () => {
    expect(parseCaseFile(SEVEN_ELEVEN)).toEqual({
      serial_number: "85334584",
      word_mark: null,
      owner_name: "7-ELEVEN, INC.",
      status_code: "800",
      registration_number: "4159074",
      filing_date: "2011-05-31",
      registration_date: "2012-06-19",
      abandonment_date: null,
      mark_drawing_code: "2000",
      nice_classes: ["004"],
      design_codes: ["260728", "261701", "261706"],
      supplemental_register: false,
      supplemental_register_amended: false,
      principal_register_amended: false,
      section_2f: false,
      section_2f_in_part: false,
    });
  });

  it("STORES a mark with no design classification", () => {
    /*
     * The behaviour this table was built to change. About four marks in five
     * carry no design codes, and the old parser dropped every one of them —
     * correct for an index that answers "which marks look like this", and
     * exactly wrong for a table whose purpose is to say how many marks read a
     * term. Dropping them is how a landscape ends up counting a fifth of the
     * register and calling it the register.
     */
    const row = parseCaseFile(WORD_ONLY);
    expect(row?.serial_number).toBe("85320000");
    expect(row?.word_mark).toBe("PLAIN WORDMARK");
    expect(row?.design_codes).toEqual([]);
  });

  it("takes the status code from the HEADER, not from a classification", () => {
    /*
     * THE COLLISION THAT MAKES `header()` NECESSARY. `<status-code>` appears in
     * `<case-file-header>` and again inside every `<classification>`, in two
     * unrelated vocabularies — 800 is "registered" on the header, 6 is a class
     * status. Scanning the whole record for the first match reads correctly
     * only while USPTO emits the header first, which is a property of the
     * file's current ordering rather than of its schema.
     *
     * Here the order is reversed on purpose. A parse that returns "6" would
     * hand `tm-status-codes.ts` a code from the wrong table and report a live
     * registration as something else entirely.
     */
    const row = parseCaseFile(`
      <serial-number>1</serial-number>
      <classifications>
        <classification>
          <international-code>009</international-code>
          <status-code>6</status-code>
        </classification>
      </classifications>
      <case-file-header>
        <status-code>800</status-code>
      </case-file-header>`);

    expect(row?.status_code).toBe("800");
  });

  it("does not read a classification's dates as the mark's", () => {
    // Same trap, different element: classifications carry their own dates.
    const row = parseCaseFile(`
      <serial-number>2</serial-number>
      <classifications>
        <classification>
          <international-code>009</international-code>
          <filing-date>19990101</filing-date>
        </classification>
      </classifications>
      <case-file-header>
        <filing-date>20200202</filing-date>
      </case-file-header>`);

    expect(row?.filing_date).toBe("2020-02-02");
  });

  it("reads the register flags that carry the descriptiveness signal", () => {
    /*
     * The whole reason phase 1 unblocks the "merely descriptive" label. These
     * are USPTO recording a refusal — a mark is on the Supplemental Register
     * BECAUSE it was found merely descriptive — so prop can count them without
     * ever making the legal judgement itself, which § Out of scope forbids.
     */
    const row = parseCaseFile(`
      <serial-number>3</serial-number>
      <case-file-header>
        <supplemental-register-in>T</supplemental-register-in>
        <supplemental-register-amended-in>T</supplemental-register-amended-in>
        <principal-register-amended-in>F</principal-register-amended-in>
        <section-2f-in>T</section-2f-in>
        <section-2f-in-part-in>F</section-2f-in-part-in>
      </case-file-header>`);

    expect(row?.supplemental_register).toBe(true);
    expect(row?.supplemental_register_amended).toBe(true);
    expect(row?.principal_register_amended).toBe(false);
    expect(row?.section_2f).toBe(true);
    expect(row?.section_2f_in_part).toBe(false);
  });

  it("keeps only well-formed six-digit codes", () => {
    // A code is always six digits. Anything else is a parse landing in the
    // wrong element, and an invented code is worse than a missing one.
    const row = parseCaseFile(`
      <serial-number>4</serial-number>
      <design-searches>
        <design-search><code>260728</code></design-search>
        <design-search><code>2607</code></design-search>
        <design-search><code>26.07.28</code></design-search>
        <design-search><code></code></design-search>
      </design-searches>`);

    expect(row?.design_codes).toEqual(["260728"]);
  });

  it("returns nothing when the record carries no serial", () => {
    // The table is keyed on it. A row without one cannot be upserted and
    // cannot be linked back to the register. The only record still dropped.
    expect(
      parseCaseFile(
        `<design-searches><design-search><code>260728</code></design-search></design-searches>`,
      ),
    ).toBeUndefined();
  });

  it("deduplicates and sorts, so one mark's codes compare stably", () => {
    const row = parseCaseFile(`
      <serial-number>5</serial-number>
      <classifications>
        <classification><international-code>009</international-code></classification>
        <classification><international-code>009</international-code></classification>
        <classification><international-code>003</international-code></classification>
      </classifications>
      <design-searches>
        <design-search><code>261706</code></design-search>
        <design-search><code>260728</code></design-search>
        <design-search><code>260728</code></design-search>
      </design-searches>`);

    expect(row?.design_codes).toEqual(["260728", "261706"]);
    expect(row?.nice_classes).toEqual(["003", "009"]);
  });

  it("takes the FIRST recorded owner", () => {
    // The chain of title is a different question, and a different table when
    // phase 2 lands. This column answers whose name is on the filing.
    const row = parseCaseFile(`
      <serial-number>6</serial-number>
      <case-file-owners>
        <case-file-owner><party-name>First Holder LLC</party-name></case-file-owner>
        <case-file-owner><party-name>Later Assignee Inc.</party-name></case-file-owner>
      </case-file-owners>`);

    expect(row?.owner_name).toBe("First Holder LLC");
  });

  it("reads an empty element as absent rather than as an empty string", () => {
    const row = parseCaseFile(SEVEN_ELEVEN);
    // A design-only mark has no wording. `null` says that; "" would render as
    // a mark whose name is blank.
    expect(row?.word_mark).toBeNull();
  });
});

describe("flag", () => {
  it("reads the VALUE, so an element present and false is false", () => {
    /*
     * USPTO emits these elements whatever the answer, so presence means
     * nothing. A parser keyed on presence would mark all twelve million
     * records as sitting on the Supplemental Register — which is to say it
     * would report the entire US register as having been refused.
     */
    expect(flag("<section-2f-in>F</section-2f-in>", "section-2f-in")).toBe(false);
    expect(flag("<section-2f-in>T</section-2f-in>", "section-2f-in")).toBe(true);
  });

  it("accepts the affirmative spellings and refuses everything else", () => {
    for (const yes of ["T", "t", "1", "Y", "true"]) {
      expect(flag(`<x>${yes}</x>`, "x")).toBe(true);
    }
    for (const no of ["F", "f", "0", "N", "false", "", " "]) {
      expect(flag(`<x>${no}</x>`, "x")).toBe(false);
    }
  });

  it("is false when the element is absent", () => {
    expect(flag("<other>T</other>", "section-2f-in")).toBe(false);
  });

  it("does not let one flag match another whose name it prefixes", () => {
    /*
     * `section-2f-in` is a prefix of `section-2f-in-part-in`, so a loose match
     * would read "acquired distinctiveness as to PART of the mark" as a claim
     * over the whole of it — a materially different concession.
     */
    expect(flag("<section-2f-in-part-in>T</section-2f-in-part-in>", "section-2f-in")).toBe(false);
  });
});

describe("usptoDate", () => {
  it("reads YYYYMMDD", () => {
    expect(usptoDate("20110531")).toBe("2011-05-31");
  });

  it("reads USPTO's all-zero date as absent", () => {
    /*
     * The file writes an unset date as zeros rather than omitting the element,
     * and Postgres refuses `0000-00-00` outright — so without this the first
     * unregistered mark in a batch fails the whole batch of two thousand.
     */
    expect(usptoDate("00000000")).toBeNull();
  });

  it("refuses a zero month or day, which is the same thing said differently", () => {
    expect(usptoDate("20110031")).toBeNull();
    expect(usptoDate("20110500")).toBeNull();
  });

  it("refuses anything that is not eight digits", () => {
    expect(usptoDate("2011")).toBeNull();
    expect(usptoDate("2011-05-31")).toBeNull();
    expect(usptoDate(undefined)).toBeNull();
    expect(usptoDate("")).toBeNull();
  });
});

describe("designRow", () => {
  it("narrows a spine row to the design index's shape", () => {
    const row = parseCaseFile(SEVEN_ELEVEN);
    expect(row && designRow(row)).toEqual({
      serial_number: "85334584",
      word_mark: null,
      owner_name: "7-ELEVEN, INC.",
      status: "800",
      nice_classes: ["004"],
      codes: ["260728", "261701", "261706"],
    });
  });

  it("drops a mark with no codes, so the design index keeps its meaning", () => {
    /*
     * The spine stores every mark; the design index must not. A row there with
     * an empty codes array can never match a design search and would only
     * inflate the coverage denominator every logo result is measured against.
     */
    const row = parseCaseFile(WORD_ONLY);
    expect(row && designRow(row)).toBeUndefined();
  });
});

describe("editionOf", () => {
  it("names the snapshot a row came from", () => {
    expect(editionOf("apc18840407-20251231-45.zip")).toBe("20251231");
  });

  it("says so rather than guessing when the name does not carry one", () => {
    expect(editionOf("something-else.zip")).toBe("unknown");
  });
});

describe("decodeEntities", () => {
  it("decodes the five XML predefined entities", () => {
    expect(decodeEntities("Ben &amp; Jerry&apos;s")).toBe("Ben & Jerry's");
    expect(decodeEntities("&lt;tag&gt;")).toBe("<tag>");
    expect(decodeEntities("&quot;quoted&quot;")).toBe('"quoted"');
  });

  it("decodes the ampersand LAST, so an escaped entity survives", () => {
    /*
     * `&amp;lt;` is the literal text "&lt;", not a less-than sign. Decoding
     * the ampersand first turns it into `&lt;` and then into `<`, silently
     * changing an owner's recorded name.
     */
    expect(decodeEntities("A&amp;lt;B")).toBe("A&lt;B");
  });

  it("leaves ordinary text alone", () => {
    expect(decodeEntities("7-ELEVEN, INC.")).toBe("7-ELEVEN, INC.");
  });
});

describe("selectPartitions", () => {
  const all = [1, 2, 45, 46, 90, 91].map((n) => ({
    fileName: `apc18840407-20251231-${String(n).padStart(2, "0")}.zip`,
  }));

  it("takes a named list", () => {
    expect(selectPartitions(all, { only: "45, 91" }).map((f) => f.fileName)).toEqual([
      "apc18840407-20251231-45.zip",
      "apc18840407-20251231-91.zip",
    ]);
  });

  it("takes a range", () => {
    expect(selectPartitions(all, { from: "45", to: "90" })).toHaveLength(3);
  });

  it("defaults to everything", () => {
    expect(selectPartitions(all, {})).toHaveLength(all.length);
  });

  it("ignores a non-numeric entry rather than selecting nothing", () => {
    expect(selectPartitions(all, { only: "45, beaver" }).map((f) => f.fileName)).toEqual([
      "apc18840407-20251231-45.zip",
    ]);
  });
});
