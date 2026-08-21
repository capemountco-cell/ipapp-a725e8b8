/**
 * Colour on a timeline is a claim.
 *
 * A green line says the right issued. A red one says it died. Getting either
 * wrong misreports a portfolio at a glance — faster and more convincingly than
 * a wrong number would, because nobody reads a colour sceptically.
 *
 * Two failures are pinned here specifically. The first is the filing: `\bFILED\b`
 * buckets as `pending` and correctly so, but painting the first line of every
 * history amber says an application was in difficulty on the day it was lodged.
 * The second is the trap `SourceRecord.resolvedStatus` was invented for, one
 * layer up — USPTO trademark wording that reads terminal on a live application.
 */
import { describe, expect, it } from "vitest";
import type { StatusEvent } from "@/domain/types";
import { statusEventTone } from "./normalize";

const event = (patch: Partial<StatusEvent> & { code: string }): StatusEvent => ({
  id: "e",
  at: "2020-12-08",
  description: "",
  ...patch,
});

describe("statusEventTone", () => {
  it("reads a filing as a milestone, not as a mark in difficulty", () => {
    // `canonicalize.ts` synthesizes exactly this code for every dated filing,
    // so it is the first line of nearly every history in the product.
    expect(statusEventTone(event({ code: "APPLICATION FILED" }))).toBe("filed");
    expect(statusEventTone(event({ code: "NEW APPLICATION" }))).toBe("filed");
    expect(statusEventTone(event({ code: "DOCKETED NEW CASE" }))).toBe("filed");
  });

  it("greens only the moment the right issued", () => {
    expect(statusEventTone(event({ code: "PATENT GRANTED" }))).toBe("granted");
    expect(statusEventTone(event({ code: "REGISTERED" }))).toBe("granted");
    expect(statusEventTone(event({ code: "Patented Case" }))).toBe("granted");
  });

  it("keeps an allowance amber rather than green", () => {
    // Examination has succeeded but nothing has issued. Green here would show a
    // right the owner does not yet hold.
    expect(statusEventTone(event({ code: "Notice of Allowance — Issued" }))).toBe("pending");
  });

  it("reds a real termination", () => {
    for (const code of ["Abandoned — Express", "Cancelled — Section 8", "Expired"]) {
      expect(statusEventTone(event({ code })), code).toBe("terminal");
    }
  });

  it("obeys resolvedStatus over wording that contradicts it", () => {
    /*
     * THE LOAD-BEARING CASE. USPTO code 690 is "Notice of Allowance-Cancelled",
     * a live application pulled back into prosecution — and the wording alone
     * hits the CANCELLED rule. Without the carried status this line renders red
     * on a mark that is very much alive.
     */
    const resolved = statusEventTone(
      event({ code: "Notice of Allowance — Cancelled", resolvedStatus: "pending" }),
    );
    expect(resolved).toBe("pending");

    // Prove the trap is real: the same wording with nothing carried goes red.
    expect(statusEventTone(event({ code: "Notice of Allowance — Cancelled" }))).toBe("terminal");
  });

  it("obeys resolvedStatus for a live registration whose wording says nothing", () => {
    // "Renewed Post Reg." and the Section 8/15 line are live registrations
    // containing no word that says so — the same reason the source record
    // carries a resolved status at all.
    for (const code of ["Renewed Post Reg.", "Section 8 and 15 — Accepted and acknowledged"]) {
      expect(statusEventTone(event({ code, resolvedStatus: "registered" })), code).toBe("granted");
    }
  });

  it("leaves an unreadable event uncoloured rather than guessing", () => {
    for (const code of ["", "   ", "MISC 4417"]) {
      expect(statusEventTone(event({ code })), JSON.stringify(code)).toBe("neutral");
    }
  });

  it("reads the description when the code carries nothing", () => {
    expect(
      statusEventTone(
        event({ code: "—", description: "Patent issued by the examining authority." }),
      ),
    ).toBe("granted");
  });
});
