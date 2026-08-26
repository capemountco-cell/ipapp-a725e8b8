/**
 * What survives a page, and whose name is on it.
 *
 * THE THING WORTH PINNING IS THE FALLBACK ORDER. A cited patent is put to the
 * REGISTER first, because that one request both confirms the citation and names
 * the applicant — and to the public document endpoint only when the register
 * did not answer, because that endpoint needs no credential and confirms
 * existence alone. Get the order wrong and every confirmed patent arrives with
 * no company on it, which is the exact defect this replaced.
 *
 * Both registers are stubbed. Nothing here reaches a network: the rules being
 * asserted are which module is asked, in what order, and what is carried out of
 * the answer — none of which is a fact about USPTO.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SourceRecord } from "@/domain/types";

const lookupPatentApplication = vi.fn();
const lookupSerial = vi.fn();

vi.mock("./uspto-patents.server", () => ({
  lookupPatentApplication: (...args: unknown[]) => lookupPatentApplication(...args),
}));
vi.mock("./markbase.server", () => ({
  lookupSerial: (...args: unknown[]) => lookupSerial(...args),
}));

/** Enough of a source record for the two fields that travel out of one. */
const record = (over: Partial<SourceRecord>): SourceRecord =>
  ({
    id: "r1",
    register: "uspto",
    retrievedAt: "2026-08-26T00:00:00.000Z",
    url: "https://example.invalid",
    assetType: "patent",
    nativeJurisdiction: "US",
    title: "",
    nativeOwnerName: "",
    nativeStatus: "",
    isDemo: false,
    ...over,
  }) as SourceRecord;

const PAGE = `<p>AAA Internet Publishing Inc.'s U.S. Patent No. RE47,533 and Serial No. 99897981.</p>`;

/** The page fetch and the document HEAD, both answered from here. */
function stubFetch(documentStatus: number) {
  return vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "HEAD") {
      return new Response(null, { status: documentStatus });
    }
    return new Response(PAGE, { status: 200, headers: { "content-type": "text/html" } });
  });
}

beforeEach(() => {
  lookupPatentApplication.mockReset();
  lookupSerial.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function read() {
  const { readArticleIdentifiers } = await import("./article-text.server");
  return readArticleIdentifiers("https://example.invalid/a-story");
}

describe("a cited patent", () => {
  it("carries the applicant and the title the register recorded on it", async () => {
    vi.stubGlobal("fetch", stubFetch(404));
    lookupPatentApplication.mockResolvedValue({
      outcome: "found",
      record: record({
        nativeOwnerName: "AAA INTERNET PUBLISHING INC.",
        title: "Method and apparatus for reducing network latency",
      }),
    });
    lookupSerial.mockResolvedValue({ outcome: "absent" });

    const result = await read();
    const patent = result?.cited.find((c) => c.kind === "patent");
    expect(patent?.number).toBe("RE47533");
    expect(patent?.holder).toBe("AAA INTERNET PUBLISHING INC.");
    expect(patent?.title).toBe("Method and apparatus for reducing network latency");
  });

  /*
    THE DOCUMENT ENDPOINT IS THE FALLBACK, AND IT CONFIRMS WITHOUT NAMING. A
    deployment whose patent register cannot be reached still shows the citation
    — with no holder beside it, because there is nothing honest to put there.
    Inventing one from the page is the line this whole feature is drawn around.
  */
  it("is still confirmed when only the document endpoint answers, with no holder", async () => {
    vi.stubGlobal("fetch", stubFetch(200));
    lookupPatentApplication.mockRejectedValue(new Error("register unreachable"));
    lookupSerial.mockResolvedValue({ outcome: "absent" });

    const result = await read();
    const patent = result?.cited.find((c) => c.kind === "patent");
    expect(patent?.number).toBe("RE47533");
    expect(patent?.holder).toBeUndefined();
  });

  /*
    NEITHER ANSWERED IS A GAP, NOT A DENIAL — § Live sources rule 6. A 404 from
    the document endpoint after a failed register lookup would be a denial; a
    non-404 is the request not completing.
  */
  it("counts as unchecked when neither register completed", async () => {
    vi.stubGlobal("fetch", stubFetch(503));
    lookupPatentApplication.mockRejectedValue(new Error("register unreachable"));
    lookupSerial.mockResolvedValue({ outcome: "unavailable" });

    const result = await read();
    expect(result?.cited).toEqual([]);
    expect(result?.unchecked).toBe(2);
  });
});

describe("a cited serial", () => {
  it("carries the owner and the mark's own words", async () => {
    vi.stubGlobal("fetch", stubFetch(404));
    lookupPatentApplication.mockResolvedValue({ outcome: "absent" });
    lookupSerial.mockResolvedValue({
      outcome: "found",
      record: record({
        assetType: "trademark",
        nativeOwnerName: "FITSTAR PRO INC.",
        title: "FITSTAR",
      }),
    });

    const result = await read();
    const mark = result?.cited.find((c) => c.kind === "serial");
    expect(mark?.holder).toBe("FITSTAR PRO INC.");
    expect(mark?.title).toBe("FITSTAR");
  });

  /*
    A MARK THE INDEX HOLDS BUT PUBLISHES NO WORDING FOR STILL EXISTS — the
    `unpresentable` outcome § The record sheet documents. Confirmed, unnamed.
  */
  it("is confirmed with no name when the index publishes no wording", async () => {
    vi.stubGlobal("fetch", stubFetch(404));
    lookupPatentApplication.mockResolvedValue({ outcome: "absent" });
    lookupSerial.mockResolvedValue({ outcome: "unpresentable" });

    const result = await read();
    const mark = result?.cited.find((c) => c.kind === "serial");
    expect(mark?.number).toBe("99897981");
    expect(mark?.holder).toBeUndefined();
  });
});
