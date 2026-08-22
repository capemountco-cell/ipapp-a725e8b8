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
import { decodeEntities, parseCaseFile, selectPartitions } from "./ingest-uspto-bulk";

/** A design-classified record, trimmed to the elements the index reads. */
const SEVEN_ELEVEN = `
  <serial-number>85334584</serial-number>
  <registration-number>4159074</registration-number>
  <case-file-header>
    <filing-date>20110531</filing-date>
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
  it("reads a design-classified record", () => {
    const row = parseCaseFile(SEVEN_ELEVEN);

    expect(row).toEqual({
      serial_number: "85334584",
      word_mark: null,
      owner_name: "7-ELEVEN, INC.",
      status: "800",
      nice_classes: ["004"],
      codes: ["260728", "261701", "261706"],
    });
  });

  it("skips a mark with no design classification", () => {
    /*
     * The ordinary case, not a failure: about four marks in five carry no
     * design codes. Treating this as an error would make a normal register
     * look broken; treating it as an empty row would fill the index with marks
     * that can never match a design search.
     */
    expect(parseCaseFile(WORD_ONLY)).toBeUndefined();
  });

  it("keeps only well-formed six-digit codes", () => {
    // A code is always six digits. Anything else is a parse landing in the
    // wrong element, and an invented code is worse than a missing one.
    const row = parseCaseFile(`
      <serial-number>1</serial-number>
      <design-searches>
        <design-search><code>260728</code></design-search>
        <design-search><code>2607</code></design-search>
        <design-search><code>26.07.28</code></design-search>
        <design-search><code></code></design-search>
      </design-searches>`);

    expect(row?.codes).toEqual(["260728"]);
  });

  it("returns nothing when the record carries no serial", () => {
    // The index is keyed on it. A row without one cannot be upserted and
    // cannot be linked back to the register.
    expect(
      parseCaseFile(
        `<design-searches><design-search><code>260728</code></design-search></design-searches>`,
      ),
    ).toBeUndefined();
  });

  it("deduplicates and sorts, so one mark's codes compare stably", () => {
    const row = parseCaseFile(`
      <serial-number>2</serial-number>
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

    expect(row?.codes).toEqual(["260728", "261706"]);
    expect(row?.nice_classes).toEqual(["003", "009"]);
  });

  it("takes the FIRST recorded owner", () => {
    // The chain of title is a different question. This table answers what a
    // mark looks like, not who holds it today.
    const row = parseCaseFile(`
      <serial-number>3</serial-number>
      <case-file-owners>
        <case-file-owner><party-name>First Holder LLC</party-name></case-file-owner>
        <case-file-owner><party-name>Later Assignee Inc.</party-name></case-file-owner>
      </case-file-owners>
      <design-searches><design-search><code>030902</code></design-search></design-searches>`);

    expect(row?.owner_name).toBe("First Holder LLC");
  });

  it("reads an empty element as absent rather than as an empty string", () => {
    const row = parseCaseFile(SEVEN_ELEVEN);
    // A design-only mark has no wording. `null` says that; "" would render as
    // a mark whose name is blank.
    expect(row?.word_mark).toBeNull();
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
