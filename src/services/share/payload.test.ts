/**
 * The one rule this module exists for: a share carrying a picture does not
 * also carry a `url`, because a sheet asked to choose between them chooses the
 * link — measured on an iPhone, from a card that had drawn correctly.
 */
import { describe, expect, it } from "vitest";
import { sharePayload } from "./payload";

const file = new File([new Uint8Array([1])], "spots-on-the-us-register.png", {
  type: "image/png",
});

const LABEL = "Share the marks reading “Spots”";
const URL_ = "https://ip.kazaa.cc/s/fyqmqp";

describe("sharePayload", () => {
  it("sends the picture ALONE when the platform will take one", () => {
    const payload = sharePayload({ label: LABEL, url: URL_, file, canShareFiles: true });
    expect(payload.files).toEqual([file]);
    /*
      The whole fix. `toBeUndefined` is not enough — a key present and empty is
      still a key the sheet can prefer — so the property must not be there.
    */
    expect(Object.hasOwn(payload, "url")).toBe(false);
  });

  it("falls back to the link when the platform refuses files", () => {
    const payload = sharePayload({ label: LABEL, url: URL_, file, canShareFiles: false });
    expect(payload.url).toBe(URL_);
    expect(payload.files).toBeUndefined();
  });

  it("sends the link when no card was drawn", () => {
    const payload = sharePayload({ label: LABEL, url: URL_, canShareFiles: true });
    expect(payload.url).toBe(URL_);
    expect(payload.files).toBeUndefined();
  });

  it("always titles the sheet, so no outcome opens unlabelled", () => {
    for (const canShareFiles of [true, false]) {
      for (const attachment of [file, undefined]) {
        expect(
          sharePayload({ label: LABEL, url: URL_, file: attachment, canShareFiles }).title,
        ).toBe(LABEL);
      }
    }
  });
});
