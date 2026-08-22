/**
 * Orchestrates a logo search across its four steps.
 *
 * WHY THE STEPS ARE VISIBLE. Each one costs something different and can fail
 * differently: reading the image spends a metered call, searching the index is
 * free, and the comparison spends one call per candidate. A single spinner over
 * all of it would hide which part failed, and hide that the expensive part had
 * not started yet. The state below drives a progress display that names the
 * step actually running.
 *
 * WHERE EACH STEP RUNS. The two vision calls are server functions, because they
 * spend a credential. The index search runs HERE, in the browser, because
 * `prop_design_index` holds public register rows readable by anyone — sending
 * it through a server function would add a hop for no gain.
 *
 * NO ACCOUNT IS REQUIRED. The allowance that keeps the metered calls bounded is
 * a global daily ceiling enforced in Postgres, so it needs no identity — see
 * `logo-quota.ts`. Nothing else in prop asks for a login and neither does this.
 */
import { useCallback, useRef, useState } from "react";

import type { IndexCoverage, IndexedMark } from "@/services/account/design-index";
import { findByDesignCodes } from "@/services/account/design-index";
import { claimSearch, recordComparisons, type AllowanceState } from "@/services/account/logo-quota";
import { markDrawingUrl, parseDesignCodes, sharedDesign } from "@/services/live/design-codes";
import type { LogoReadingResult, VisualVerdictResult } from "@/services/live/logo-vision";
import { compareLogo, readLogo } from "@/services/live/source-status";

export type LogoStep = "idle" | "reading" | "searching" | "comparing" | "done" | "error";

export interface LogoCandidate {
  serialNumber: string;
  wordMark: string | undefined;
  ownerName: string | undefined;
  status: string | undefined;
  niceClasses: string[];
  codes: string[];
  drawingUrl: string;
  shared: ReturnType<typeof sharedDesign>;
  /** Design-code agreement. How prop FOUND this mark. */
  codeScore: number;
  /** What the two pictures share, by eye. Absent when the comparison did
   * not run — never defaulted to zero, which would read as "no resemblance". */
  visual?: VisualVerdictResult | undefined;
}

export interface LogoSearchState {
  step: LogoStep;
  reading: LogoReadingResult | undefined;
  candidates: LogoCandidate[];
  coverage: IndexCoverage | undefined;
  allowance: AllowanceState | undefined;
  /** Set when the search stopped for a reason the reader needs stated. */
  message: string | undefined;
}

const IDLE: LogoSearchState = {
  step: "idle",
  reading: undefined,
  candidates: [],
  coverage: undefined,
  allowance: undefined,
  message: undefined,
};

/** How many indexed marks get the expensive side-by-side look. */
const COMPARE_TOP = 6;

/** Rank an indexed mark against the reading's codes. */
function score(
  subject: ReturnType<typeof parseDesignCodes>,
  mark: IndexedMark,
  rarity: (code: ReturnType<typeof parseDesignCodes>[number]) => number,
  similarity: (
    a: ReturnType<typeof parseDesignCodes>,
    b: ReturnType<typeof parseDesignCodes>,
    r: typeof rarity,
  ) => number,
): LogoCandidate | undefined {
  const codes = parseDesignCodes(mark.codes);
  if (codes.length === 0) return undefined;

  const codeScore = similarity(subject, codes, rarity);
  if (codeScore <= 0) return undefined;

  return {
    serialNumber: mark.serialNumber,
    wordMark: mark.wordMark,
    ownerName: mark.ownerName,
    status: mark.status,
    niceClasses: mark.niceClasses,
    codes: codes.map((c) => c.formatted),
    drawingUrl: markDrawingUrl(mark.serialNumber),
    shared: sharedDesign(subject, codes),
    codeScore,
  };
}

export function useLogoSearch() {
  const [state, setState] = useState<LogoSearchState>(IDLE);
  const running = useRef(false);

  const reset = useCallback(() => setState(IDLE), []);

  const run = useCallback(async (image: { data: string; mediaType: string }, classes: string[]) => {
    if (running.current) return;
    running.current = true;

    /*
     * Busy FIRST, before anything that can be slow.
     *
     * The allowance check is a network call, and setting the step after it
     * meant a click produced no visible change until it came back. On a screen
     * that spends money, a button that appears to do nothing is the one state
     * never worth shipping.
     */
    setState({ ...IDLE, step: "reading" });

    try {
      /*
       * The allowance, claimed BEFORE anything is spent.
       *
       * No account: the ceiling that matters is global, so it needs no
       * identity to enforce. An unreadable counter refuses rather than
       * assuming room — reading a failed check as "plenty left" turns an
       * outage into an unbounded bill.
       */
      const allowance = await claimSearch();
      if (!allowance.allowed) {
        setState({
          ...IDLE,
          step: "error",
          allowance,
          message:
            allowance.reason === "client"
              ? `That is ${allowance.clientLimit} logo checks from this browser today. The limit resets on a rolling 24 hours.`
              : allowance.reason === "global"
                ? "prop has reached its shared daily limit for logo checks. Reading an image costs a metered request, so the ceiling is what keeps this open to everyone without an account. Try again tomorrow."
                : "The allowance could not be checked, so nothing was run. This is a precaution, not a finding about your image.",
        });
        return;
      }

      setState({ ...IDLE, step: "reading", allowance });

      const reading = await readLogo({ data: image });
      if (!reading) {
        setState({
          ...IDLE,
          step: "error",
          allowance,
          message:
            "prop could not read the image. That is a limit of the retrieval, not a finding about the mark.",
        });
        return;
      }

      if (!reading.reading.isFigurative || reading.codes.length === 0) {
        setState({
          step: "done",
          reading,
          candidates: [],
          coverage: undefined,
          allowance,
          message: reading.reading.isFigurative
            ? "USPTO's manual has no code for anything prop could identify here. That is a gap in the reading, not a finding about the register."
            : "prop read this as text with no pictorial element, so there is no design classification to compare. Search the wording instead.",
        });
        return;
      }

      setState((prev) => ({ ...prev, step: "searching", reading }));

      const found = await findByDesignCodes(reading.codes, { classes });
      if (found.unavailable) {
        setState({
          step: "error",
          reading,
          candidates: [],
          coverage: found.coverage,
          allowance,
          message:
            "prop's design index could not be reached, so no comparison was made. This is not a finding that nothing similar exists.",
        });
        return;
      }

      const { codeRarity, designSimilarity, REGISTER_FREQUENCY } =
        await import("@/services/live/design-codes");
      const subject = parseDesignCodes(reading.codes);
      const rarity = codeRarity(
        found.marks.map((m) => parseDesignCodes(m.codes)),
        REGISTER_FREQUENCY,
      );

      const candidates = found.marks
        .map((mark) => score(subject, mark, rarity, designSimilarity))
        .filter((c): c is LogoCandidate => !!c)
        .sort((a, b) => b.codeScore - a.codeScore);

      if (candidates.length === 0) {
        setState({
          step: "done",
          reading,
          candidates: [],
          coverage: found.coverage,
          allowance,
          message: undefined,
        });
        await recordComparisons(0);
        return;
      }

      setState({
        step: "comparing",
        reading,
        candidates,
        coverage: found.coverage,
        allowance,
        message: undefined,
      });

      const top = candidates.slice(0, COMPARE_TOP);
      const verdicts = await compareLogo({
        data: {
          image,
          candidates: top.map((c) => ({
            serialNumber: c.serialNumber,
            drawingUrl: c.drawingUrl,
          })),
        },
      });

      const byId = new Map(verdicts.map((v) => [v.serialNumber, v]));
      const judged = candidates.map((c) => ({ ...c, visual: byId.get(c.serialNumber) }));

      /*
       * Re-ranked by what the pictures show, code score breaking ties.
       *
       * Codes decide what prop LOOKS at; the drawings decide what it shows
       * first. A candidate the comparison could not reach keeps its
       * code-score position rather than sinking — an unrun comparison is
       * missing evidence, not evidence of dissimilarity.
       */
      judged.sort((a, b) => {
        const av = a.visual?.resemblance;
        const bv = b.visual?.resemblance;
        if (av !== undefined && bv !== undefined) return bv - av || b.codeScore - a.codeScore;
        if (av !== undefined) return -1;
        if (bv !== undefined) return 1;
        return b.codeScore - a.codeScore;
      });

      setState({
        step: "done",
        reading,
        candidates: judged,
        coverage: found.coverage,
        allowance,
        message: undefined,
      });

      // Recorded only once the work actually happened. A search that never
      // reached the model cost nothing and must not cost an allowance.
      await recordComparisons(verdicts.length);
    } catch (error) {
      /*
       * Nothing here may leave the screen silent.
       *
       * Every branch above sets a message, but an exception would skip them
       * all and return the panel to a bare button — which reads as "nothing
       * happened" rather than as a failure, and invites a second click that
       * spends again.
       */
      console.error("logo search failed", error);
      setState({
        ...IDLE,
        step: "error",
        message:
          "The search stopped before it finished. This is a fault in the retrieval, not a finding about your image.",
      });
    } finally {
      running.current = false;
    }
  }, []);

  return { ...state, run, reset };
}
