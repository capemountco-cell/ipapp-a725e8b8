/**
 * The four outcomes of a single-serial lookup.
 *
 * THE POINT OF THIS FILE IS THAT THREE OF THEM ARE NOT "no record", and the
 * fourth is. A caller handed a nullable record cannot tell "the index answered
 * and holds nothing under this serial" from "the request never completed", and
 * printing the second as the first is § Live sources rule 6 broken at the point
 * it matters most: the record sheet opens FROM a list that just showed the
 * reader that mark, so "no such record" would contradict the screen behind it.
 *
 * `unpresentable` is the one that looks like an edge case and is not. A
 * design-only mark is registered as a picture and the index publishes
 * `word_mark: null` for it, so `toTrademarkRecords` drops the row — a real
 * record prop has nothing to title, which is a third sentence again.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupSerial } from "./markbase.server";

const RETRIEVED = "2026-08-24T00:00:00.000Z";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** One index row, in the shape `/trademark/{serial}` returns. */
const record = (over: Record<string, unknown> = {}) => ({
  serial_number: "98038092",
  word_mark: "ORKUT",
  owner_name: "Hello Network, Inc.",
  goods_services: "Online social networking services",
  filing_date: "2023-06-12",
  status_code: "731",
  international_codes: ["009", "035"],
  ...over,
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("lookupSerial", () => {
  it("maps a record the index holds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(record())),
    );

    const result = await lookupSerial("98038092", RETRIEVED);

    expect(result.outcome).toBe("found");
    if (result.outcome !== "found") throw new Error("unreachable");
    expect(result.record.applicationNumber).toBe("98038092");
    expect(result.record.title).toBe("ORKUT");
    expect(result.record.nativeOwnerName).toBe("Hello Network, Inc.");
    // Resolved from the numeric CODE, never from its wording — 731 is an
    // intent-to-use extension, which is a live application.
    expect(result.record.resolvedStatus).toBe("pending");
    expect(result.record.retrievedAt).toBe(RETRIEVED);
  });

  it("reads a 404 as the index answering, not as a failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: "not found" }, 404)),
    );

    expect((await lookupSerial("00000001", RETRIEVED)).outcome).toBe("absent");
  });

  it("reports a failed request as unavailable, never as an empty register", async () => {
    // A 500 is retried by `http.server.ts` and then throws. Whatever the shape,
    // the request did not complete — and that is a gap, not a finding.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: "boom" }, 500)),
    );

    expect((await lookupSerial("98038092", RETRIEVED)).outcome).toBe("unavailable");
  });

  it("reports a transport failure as unavailable too", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );

    expect((await lookupSerial("98038092", RETRIEVED)).outcome).toBe("unavailable");
  });

  it("separates a record it cannot title from one that does not exist", async () => {
    // A design-only mark: the index publishes the serial and the owner, and no
    // word mark at all. Calling that "absent" would deny a record the register
    // holds.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(record({ word_mark: null }))),
    );

    expect((await lookupSerial("98038092", RETRIEVED)).outcome).toBe("unpresentable");
  });

  it("does not reach the network for an empty serial", async () => {
    const fetchMock = vi.fn(async () => json(record()));
    vi.stubGlobal("fetch", fetchMock);

    expect((await lookupSerial("   ", RETRIEVED)).outcome).toBe("absent");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
