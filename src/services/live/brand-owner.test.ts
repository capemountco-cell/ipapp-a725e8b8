/**
 * The one place prop follows a link between two registers on the reader's
 * behalf, so the tests are about when it REFUSES to.
 */
import { describe, expect, it } from "vitest";
import { FLOOR, MARGIN, describeBrandOwner, readBrandOwner } from "./brand-owner";

const landscape = (owners: Array<[string, number]>, marks: number) => ({
  owners: owners.map(([name, count]) => ({ name, marks: count })),
  marks: { length: marks },
});

describe("readBrandOwner", () => {
  /*
   * The measured case this exists for. Taken live from the index, the marks
   * reading IPOD are held 8-1-1 — so the register itself points at one company
   * and prop can follow that to its patents without guessing anything.
   */
  it("leads with the owner the register points at", () => {
    // The real split, walked off the live index: 54 marks read IPOD, Apple
    // holds 24 of them under two spellings and the next holder has 2.
    const reading = readBrandOwner(
      landscape(
        [
          ["APPLE INC.", 24],
          ["North Shore Development Group, Inc.", 2],
          ["Ipodz Worldwide Entertainment Inc.", 2],
        ],
        54,
      ),
    );
    expect(reading.leading?.name).toBe("APPLE INC.");
    expect(reading.matched).toBe(54);
  });

  /*
   * WHY THE BAR IS NOT A MAJORITY, in one assertion. Apple holds 44% of the
   * marks reading IPOD — a majority rule abstains on a word where the register
   * could hardly be pointing harder, because twenty other parties hold one or
   * two marks each and long fragmented tails are normal for a searchable word.
   */
  it("leads on a plurality, because a majority is the wrong bar", () => {
    const reading = readBrandOwner(
      landscape(
        [
          ["APPLE INC.", 24],
          ["Next", 2],
        ],
        54,
      ),
    );
    expect(reading.leading?.marks).toBe(24);
    expect(24 / 54).toBeLessThan(0.5);
  });

  /*
   * INVARIANT 8. A word reaching a dozen unrelated businesses is exactly what
   * entity resolution exists to hand over. Naming one of them would be prop
   * deciding which company a string means, from the string.
   */
  it("names nobody when the leader is not clear of the field", () => {
    // Measured on "spots": leads 2 marks to 1, which is a coin toss wearing a
    // rank rather than the register pointing at a company.
    const reading = readBrandOwner(
      landscape(
        [
          ["DeRicco, Salvatore", 2],
          ["Claybourne, Randy", 1],
          ["Legendsoft, Inc.", 1],
        ],
        10,
      ),
    );
    expect(reading.leading).toBeUndefined();
    expect(reading.runnerUp?.name).toBe("Claybourne, Randy");
  });

  /*
   * THE CONDITION THAT DOES THE REAL WORK. A majority share alone is satisfied
   * by a tie at half each, and two companies with an equal claim on a word is
   * the case that must never be settled silently.
   */
  it("refuses a tie, even at a majority share", () => {
    expect(
      readBrandOwner(
        landscape(
          [
            ["A Corp", 2],
            ["B Corp", 2],
          ],
          4,
        ),
      ).leading,
    ).toBeUndefined();
  });

  it("leads on a sole owner, and says it is one mark", () => {
    const reading = readBrandOwner(landscape([["Sole Holder LLC", 1]], 1));
    expect(reading.leading?.name).toBe("Sole Holder LLC");
    expect(describeBrandOwner(reading, "Zyzzyx")).toBe(
      "Sole Holder LLC is recorded as owner on the 1 US mark reading “Zyzzyx”.",
    );
  });

  it("claims nothing from an empty landscape", () => {
    expect(readBrandOwner(landscape([], 0)).leading).toBeUndefined();
    // An owner counted where no mark matched would be a figure with no records
    // behind it — the shape this product refuses everywhere else.
    expect(readBrandOwner(landscape([["Ghost Inc.", 3]], 0)).leading).toBeUndefined();
  });

  /*
   * THE FLOOR, WHICH THE MARGIN ALONE WOULD NOT CATCH. Three marks against a
   * tail of singletons clears 3x and still describes a word nobody holds.
   */
  it("names nobody when the leader is clear but tiny", () => {
    const owners: Array<[string, number]> = [["Leader LLC", 3]];
    for (let i = 0; i < 17; i += 1) owners.push([`Holder ${String(i)}`, 1]);
    expect(readBrandOwner(landscape(owners, 20)).leading).toBeUndefined();
  });

  it("holds both thresholds where the sentence can cite them", () => {
    expect(MARGIN).toBe(3);
    expect(FLOOR).toBe(0.25);
    // Exactly 3x qualifies, so the boundary is stated rather than implied.
    expect(
      readBrandOwner(
        landscape(
          [
            ["Clear", 6],
            ["Other", 2],
          ],
          12,
        ),
      ).leading?.name,
    ).toBe("Clear");
    expect(
      readBrandOwner(
        landscape(
          [
            ["Just Under", 4],
            ["Other", 3],
          ],
          9,
        ),
      ).leading,
    ).toBeUndefined();
  });
});

describe("describeBrandOwner", () => {
  it("names the evidence rather than asserting the link", () => {
    const reading = readBrandOwner(
      landscape(
        [
          ["APPLE INC.", 8],
          ["EBB", 1],
        ],
        10,
      ),
    );
    expect(describeBrandOwner(reading, "iPod")).toBe(
      "APPLE INC. is recorded as owner on 8 of the 10 US marks reading “iPod”.",
    );
  });

  it("says nothing when there is nothing to say", () => {
    expect(describeBrandOwner({ matched: 4 }, "Spots")).toBeUndefined();
  });
});
