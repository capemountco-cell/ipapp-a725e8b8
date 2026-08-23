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
  DESCRIPTIVENESS_STATEMENTS,
  decodeEntities,
  designRow,
  editionOf,
  flag,
  parseCaseFile,
  parseOwners,
  parseStatements,
  resolveStatements,
  selectPartitions,
  surveyStatements,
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

describe("parseOwners", () => {
  /** A mark that changed hands: applicant, owner at publication, assignee. */
  const CHAIN = `
    <case-file-owners>
      <case-file-owner>
        <entry-number>1</entry-number>
        <party-type>10</party-type>
        <party-name>Original Applicant LLC</party-name>
        <legal-entity-type-code>03</legal-entity-type-code>
        <city>Austin</city>
        <state>TX</state>
        <country>US</country>
      </case-file-owner>
      <case-file-owner>
        <entry-number>1</entry-number>
        <party-type>20</party-type>
        <party-name>Owner At Publication Inc.</party-name>
      </case-file-owner>
      <case-file-owner>
        <entry-number>1</entry-number>
        <party-type>40</party-type>
        <party-name>Assignee After Registration Corp</party-name>
      </case-file-owner>
    </case-file-owners>`;

  it("keeps EVERY link in the chain, not only the last", () => {
    /*
     * § Domain invariant 3: deduplication never discards provenance. The chain
     * is also what makes an assignment count and an ownership conflict
     * derivable rather than asserted, which invariant 7 requires.
     */
    const rows = parseOwners(CHAIN, "12345678");
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.party_type)).toEqual(["10", "20", "40"]);
  });

  it("reads the address fields the register records", () => {
    const first = parseOwners(CHAIN, "12345678")[0];
    expect(first).toMatchObject({
      serial_number: "12345678",
      party_type: "10",
      entry_number: "1",
      name: "Original Applicant LLC",
      legal_entity_type_code: "03",
      city: "Austin",
      state: "TX",
      country: "US",
    });
  });

  it("leaves absent fields null rather than empty", () => {
    const last = parseOwners(CHAIN, "12345678")[2];
    expect(last?.city).toBeNull();
    expect(last?.legal_entity_type_code).toBeNull();
  });

  it("keys on position when the record carries no entry number", () => {
    /*
     * Both halves of the key are optional in the DTD, and a row with neither is
     * still a real owner the register recorded. Falling back to the element's
     * own position keeps it storable, and the fallback is stable across runs so
     * a re-run upserts rather than duplicating.
     */
    const rows = parseOwners(
      `<case-file-owners>
         <case-file-owner><party-name>No Key Co</party-name></case-file-owner>
       </case-file-owners>`,
      "1",
    );
    expect(rows[0]?.entry_number).toBe("p0");
    expect(rows[0]?.party_type).toBe("");
  });

  it("drops a repeated key rather than failing the whole batch", () => {
    // A primary-key collision inside one request rejects all two thousand rows
    // with it, so a malformed record would cost a partition rather than itself.
    const rows = parseOwners(
      `<case-file-owners>
         <case-file-owner><entry-number>1</entry-number><party-type>10</party-type>
           <party-name>First</party-name></case-file-owner>
         <case-file-owner><entry-number>1</entry-number><party-type>10</party-type>
           <party-name>Duplicate</party-name></case-file-owner>
       </case-file-owners>`,
      "1",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("First");
  });

  it("returns nothing for a record with no owners block", () => {
    expect(parseOwners(WORD_ONLY, "85320000")).toEqual([]);
  });
});

describe("parseStatements", () => {
  it("JOINS a statement split across repeating text elements", () => {
    /*
     * THE TRAP THAT WOULD HAVE TRUNCATED EVERY DISCLAIMER. `<text>` is
     * documented as a 40-position field occurring "zero or more times" — it is
     * the overflow of a fixed-width record, so one statement arrives as several
     * elements. Taking the first would cut the sentence mid-word, and a
     * half-quoted disclaimer is worse than none: it reads as the register
     * having said less than it did.
     */
    const rows = parseStatements(
      `<case-file-statements>
         <case-file-statement>
           <type-code>D10000</type-code>
           <text>No claim is made to the exclusive right</text>
           <text> to use ROBOTAXI apart from the mark</text>
           <text> as shown.</text>
         </case-file-statement>
       </case-file-statements>`,
      "98765432",
      DESCRIPTIVENESS_STATEMENTS,
    );

    expect(rows[0]?.statement_text).toBe(
      "No claim is made to the exclusive right to use ROBOTAXI apart from the mark as shown.",
    );
  });

  it("filters by the CATEGORY, which is the first two positions", () => {
    // Positions 3-6 vary per statement and are not what anyone filters on.
    const xml = `<case-file-statements>
        <case-file-statement><type-code>D10000</type-code><text>disclaimer</text></case-file-statement>
        <case-file-statement><type-code>GS0181</type-code><text>goods</text></case-file-statement>
        <case-file-statement><type-code>TF0000</type-code><text>2f limit</text></case-file-statement>
      </case-file-statements>`;

    const kept = parseStatements(xml, "1", DESCRIPTIVENESS_STATEMENTS);
    expect(kept.map((r) => r.type_code)).toEqual(["D10000", "TF0000"]);
  });

  it("takes every category when the filter is empty", () => {
    // `STATEMENTS=all` — the one run that also captures goods and services.
    const rows = parseStatements(
      `<case-file-statements>
         <case-file-statement><type-code>GS0181</type-code><text>goods</text></case-file-statement>
       </case-file-statements>`,
      "1",
      [],
    );
    expect(rows).toHaveLength(1);
  });

  it("numbers statements sharing a type code, so the second is not lost", () => {
    /*
     * A mark can disclaim more than one word. Without an ordinal both rows key
     * on the same pair and the second overwrites the first on upsert — a
     * silent loss of exactly the fact this table exists to hold.
     */
    const rows = parseStatements(
      `<case-file-statements>
         <case-file-statement><type-code>D00000</type-code><text>first</text></case-file-statement>
         <case-file-statement><type-code>D00000</type-code><text>second</text></case-file-statement>
       </case-file-statements>`,
      "1",
      DESCRIPTIVENESS_STATEMENTS,
    );

    expect(rows.map((r) => r.ordinal)).toEqual([0, 1]);
    expect(rows.map((r) => r.statement_text)).toEqual(["first", "second"]);
  });

  it("decodes entities, so an owner's own wording survives", () => {
    const rows = parseStatements(
      `<case-file-statements>
         <case-file-statement><type-code>D00000</type-code>
           <text>BEN &amp; JERRY&apos;S</text></case-file-statement>
       </case-file-statements>`,
      "1",
      DESCRIPTIVENESS_STATEMENTS,
    );
    expect(rows[0]?.statement_text).toBe("BEN & JERRY'S");
  });

  it("skips a statement with no type code, which cannot be keyed", () => {
    const rows = parseStatements(
      `<case-file-statements>
         <case-file-statement><text>orphan</text></case-file-statement>
       </case-file-statements>`,
      "1",
      DESCRIPTIVENESS_STATEMENTS,
    );
    expect(rows).toEqual([]);
  });

  it("reads an empty statement as absent rather than as an empty string", () => {
    const rows = parseStatements(
      `<case-file-statements>
         <case-file-statement><type-code>D00000</type-code></case-file-statement>
       </case-file-statements>`,
      "1",
      DESCRIPTIVENESS_STATEMENTS,
    );
    expect(rows[0]?.statement_text).toBeNull();
  });
});

describe("surveyStatements", () => {
  /*
   * The diagnostic that exists because the first real run reported 919
   * statements and zero disclaiming marks — a number that is not a plausible
   * property of the register and that nothing in the run could explain.
   */
  it("reports the categories present, whatever the filter would keep", () => {
    const survey = surveyStatements(`
      <case-file-statements>
        <case-file-statement><type-code>GS0181</type-code><text>goods</text></case-file-statement>
        <case-file-statement><type-code>D10000</type-code><text>disclaimer</text></case-file-statement>
      </case-file-statements>`);

    expect(survey.hasBlock).toBe(true);
    expect(survey.elements).toBe(2);
    expect(survey.entries.map((e) => e.category)).toEqual(["GS", "D1"]);
  });

  it("carries the TEXT beside the code, which is what named an undocumented one", () => {
    /*
      A code alone could only raise the question. Partition 45 contains no `D0`
      and no `D1` — the two disclaimer codes USPTO's daily-XML DTD defines — and
      41,651 statements under `DS`, which that DTD never mentions. A sample of
      the wording is what turns that from a guess into a reading.
    */
    const survey = surveyStatements(`
      <case-file-statements>
        <case-file-statement><type-code>DS0000</type-code>
          <text>No claim is made to the exclusive right</text>
          <text> to use ROBOTAXI apart from the mark as shown.</text>
        </case-file-statement>
      </case-file-statements>`);

    expect(survey.entries[0]?.text).toBe(
      "No claim is made to the exclusive right to use ROBOTAXI apart from the mark as shown.",
    );
  });

  it("separates 'no block' from 'block with no type codes'", () => {
    // The two answers need different fixes, so they must not look the same.
    expect(surveyStatements(WORD_ONLY)).toMatchObject({ hasBlock: false, entries: [] });
    expect(
      surveyStatements(`<case-file-statements>
         <case-file-statement><text>untyped</text></case-file-statement>
       </case-file-statements>`),
    ).toMatchObject({ hasBlock: true, elements: 1, entries: [] });
  });

  it("does not depend on parseStatements, so a filter bug cannot hide", () => {
    // A category the filter would drop still shows up in the survey.
    expect(
      surveyStatements(`<case-file-statements>
        <case-file-statement><type-code>ZZ9999</type-code><text>x</text></case-file-statement>
      </case-file-statements>`).entries.map((e) => e.category),
    ).toEqual(["ZZ"]);
  });
});

describe("resolveStatements", () => {
  it("defaults to the descriptiveness slice", () => {
    expect(resolveStatements("")).toEqual(DESCRIPTIVENESS_STATEMENTS);
    expect(resolveStatements("   ")).toEqual(DESCRIPTIVENESS_STATEMENTS);
  });

  it("takes every category on 'all', which is the empty filter", () => {
    expect(resolveStatements("all")).toEqual([]);
    expect(resolveStatements("ALL")).toEqual([]);
  });

  it("accepts a named list of real categories", () => {
    expect(resolveStatements("d0,d1")).toEqual(["D0", "D1"]);
    expect(resolveStatements("GS")).toEqual(["GS"]);
  });

  it("FALLS BACK ON A TYPO instead of storing nothing", () => {
    /*
     * The bug this function exists for. Slicing any input to two characters
     * turned `STATEMENTS=banana` into the category "BA", which matches nothing
     * in USPTO's vocabulary — so the run stored zero statements and the table
     * later read as "no mark in the register disclaims anything". A request
     * that never really ran, presented as a finding, arriving through a config
     * value this time.
     */
    const warnings: string[] = [];
    expect(resolveStatements("banana", (m) => warnings.push(m))).toEqual(
      DESCRIPTIVENESS_STATEMENTS,
    );
    expect(warnings[0]).toContain("BANANA");
    expect(warnings[0]).toContain("two characters");
  });

  it("falls back on the WHOLE setting when one entry is wrong", () => {
    // Silently keeping the valid half would narrow the run in a way nobody
    // asked for, which is the same class of surprise in a smaller size.
    expect(resolveStatements("d0,banana")).toEqual(DESCRIPTIVENESS_STATEMENTS);
  });

  it("names the documented vocabulary when it rejects on shape", () => {
    const warnings: string[] = [];
    resolveStatements("banana", (m) => warnings.push(m));
    for (const category of ["D0", "D1", "TF", "GS", "DS"]) {
      expect(warnings[0]).toContain(category);
    }
  });

  it("ACCEPTS a well-formed code the documentation does not list, and says so", () => {
    /*
      Trusting the documentation over the data would have been the expensive
      mistake here. USPTO's daily-XML DTD defines the disclaimer codes as D0 and
      D1; partition 45 of the annual file contains neither, and 41,651
      statements under `DS`, which the DTD never mentions. A whitelist alone
      would have refused the one setting needed to capture them.
    */
    const warnings: string[] = [];
    // DS is now documented here BECAUSE the data taught it, so it passes quietly.
    expect(resolveStatements("ds", (m) => warnings.push(m))).toEqual(["DS"]);
    expect(warnings).toHaveLength(0);
    // Anything else well-formed is still used, and still said out loud.
    expect(resolveStatements("zz", (m) => warnings.push(m))).toEqual(["ZZ"]);
    expect(warnings[0]).toContain("not in USPTO's documented list");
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
