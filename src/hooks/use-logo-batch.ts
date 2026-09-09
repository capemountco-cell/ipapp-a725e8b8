/**
 * Runs logos through the design search — one result per image.
 *
 * ONE RUNNER, NOT TWO. A single dropped logo is a batch of one. There was a
 * separate single-image hook for a while and the two drifted immediately: the
 * comparison depth, the allowance handling and the empty-result wording all had
 * to be right in both places, and only one of them was tested. A batch of one
 * is the same operation, so it is the same code.
 *
 * WHY A BATCH IS ITS OWN THING. Dropping an archive of twenty logos is a
 * request for twenty answers, each tied to the file it came from — not one
 * merged list where a reader cannot tell which mark matched which upload. Every
 * row keeps its own image, its own step, and its own failure.
 *
 * SEQUENTIAL, DELIBERATELY. Each image costs a metered read plus one call per
 * comparison, so twenty in parallel is twenty times the burst against a rate
 * limit — and a rate-limited failure halfway through looks identical to "no
 * matches" unless every row carries its own error. One at a time also lets the
 * screen show real progress instead of a spinner over the whole set.
 *
 * IT STOPS WHEN THE ALLOWANCE DOES. A batch that ran past a refused claim would
 * spend nothing and fill the screen with empty results that look like findings.
 * The first refusal ends the run, and every row it did not reach says so.
 *
 * WHERE EACH STEP RUNS. The two vision calls are server functions, because they
 * spend a credential. The index search runs here, in the browser, because
 * `prop_design_index` holds public register rows readable by anyone — a server
 * function would add a hop for no gain.
 *
 * NO ACCOUNT IS REQUIRED. The ceiling that bounds the metered calls is a global
 * daily one enforced in Postgres, so it needs no identity — see `logo-quota.ts`.
 */
import { useCallback, useRef, useState } from "react";

import type { DroppedImage } from "@/services/file-intent";
import { claimSearch, recordComparisons, type AllowanceState } from "@/services/account/logo-quota";
import { findByDesignCodes, type IndexCoverage } from "@/services/account/design-index";
import { markDrawingUrl, parseDesignCodes, sharedDesign } from "@/services/live/design-codes";
import type { LogoReadingResult, VisualVerdictResult } from "@/services/live/logo-vision";
import { describeUnreadable, isReadingResult } from "@/services/live/logo-vision";
import { compareLogo, findMarkHolders, readLogo } from "@/services/live/source-status";
import { questionsFrom, type MarkHolding } from "@/services/live/mark-holders";

/**
 * Where one image has got to.
 *
 * The steps are separate because each costs something different and fails
 * differently: reading the image spends a metered call, searching the index is
 * free, and comparing spends one call per candidate. A single spinner over all
 * of it would hide which part failed — and hide that the expensive part had not
 * started.
 */
export type RowState =
  "queued" | "reading" | "searching" | "comparing" | "done" | "failed" | "skipped";

export interface BatchMatch {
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
  /**
   * What the two pictures share, by eye. Absent when the comparison did not
   * run — never defaulted to zero, which would read as "no resemblance".
   */
  visual?: VisualVerdictResult | undefined;
}

export interface BatchRow {
  image: DroppedImage;
  state: RowState;
  reading: LogoReadingResult | undefined;
  matches: BatchMatch[];
  coverage: IndexCoverage | undefined;
  /**
   * How many indexed marks MATCHED, not how many were compared.
   *
   * The two diverge now the index is large: one upload matched 8,865 and the
   * cap returned 200. Reporting the cap as the total presents a truncation as a
   * fact about the register.
   */
  totalMatched: number;
  /**
   * Who the register records as holding the names READ out of the image.
   *
   * The other branch of the funnel. A logo is compared by design code; a
   * screenshot names a brand and a company in plain text, and the question it
   * raises — does that company hold that mark? — is answered from the register
   * by name instead.
   */
  holdings: MarkHolding[];
  /** Why this row has no matches, when that needs saying. */
  message: string | undefined;
}

/**
 * How many indexed marks per image get the expensive side-by-side look.
 *
 * Fewer per image in a batch, because the cost is per comparison and a batch
 * multiplies it by the number of images. Twenty logos at six each is a hundred
 * and twenty metered calls for one drop.
 */
export const compareDepth = (imageCount: number): number => (imageCount === 1 ? 6 : 3);

const queued = (image: DroppedImage): BatchRow => ({
  image,
  state: "queued",
  holdings: [],
  totalMatched: 0,
  reading: undefined,
  matches: [],
  coverage: undefined,
  message: undefined,
});

const refusalMessage = (reason: AllowanceState["reason"]): string => {
  switch (reason) {
    /*
     * The only ceiling left, and the only one a reader can meet. It sits far
     * above ordinary use, so reaching it means something is looping rather than
     * someone is researching — which is exactly what it is there to stop.
     */
    case "global":
      return "Not run — Bird reached its daily ceiling for logo checks across everyone. Reading an image costs a metered request, and that ceiling is what keeps this open with no account and no per-visitor limit.";
    /*
     * Named separately from a failed check, because they send a reader to
     * different places. This one is a build with no Supabase configuration —
     * nothing is wrong with the counter, there isn't one.
     */
    case "unconfigured":
      return "Not run — the logo search could not start, so nothing was spent. A gap on Bird\u2019s side rather than a finding about the image; try again in a moment.";
    /*
     * BIRD ANSWERED AND HAS NO COUNTER TO CLAIM AGAINST, which is not the same
     * as a check that missed — and the old sentence covered both. This one is
     * settled: the allowance is claimed before anything is spent, so with no
     * counter there is nothing to claim and no amount of trying changes that.
     * Saying so is the honest half; WHY belongs to the operator rather than to
     * a reader, per § What a reader is never told.
     */
    case "no-counter":
      return "Not run — the logo search is not available here yet, so nothing was spent. Not a finding about the image.";
    default:
      return "Not run — the allowance could not be checked, so nothing was spent. A precaution, not a finding about the image.";
  }
};

export function useLogoBatch() {
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [allowance, setAllowance] = useState<AllowanceState | undefined>();
  const [running, setRunning] = useState(false);
  const busy = useRef(false);

  const reset = useCallback(() => {
    setRows([]);
    setAllowance(undefined);
  }, []);

  const patch = useCallback((index: number, next: Partial<BatchRow>) => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...next } : row)));
  }, []);

  const run = useCallback(
    async (images: DroppedImage[], classes: string[]) => {
      if (busy.current || images.length === 0) return;
      busy.current = true;

      /*
       * Busy FIRST, before anything that can be slow.
       *
       * The allowance check is a network call, and setting state after it meant
       * a click produced no visible change until it came back. On a screen that
       * spends money, a button that appears to do nothing is the one state
       * never worth shipping.
       */
      setRunning(true);
      setRows(images.map(queued));
      setAllowance(undefined);

      const depth = compareDepth(images.length);

      try {
        const { codeRarity, designSimilarity, REGISTER_FREQUENCY } =
          await import("@/services/live/design-codes");

        for (let index = 0; index < images.length; index += 1) {
          const image = images[index];
          if (!image) continue;

          /*
           * Claimed per IMAGE, because each one spends. A batch is not one
           * search that happens to contain many pictures.
           */
          const claim = await claimSearch();
          setAllowance(claim);

          if (!claim.allowed) {
            /*
             * Everything from here on is marked skipped rather than left
             * queued. A row stuck on "queued" reads as still working, and a
             * batch that quietly stops is one a reader takes as complete.
             */
            const message = refusalMessage(claim.reason);
            setRows((current) =>
              current.map((row, i) => (i >= index ? { ...row, state: "skipped", message } : row)),
            );
            break;
          }

          patch(index, { state: "reading" });

          try {
            const outcome = await readLogo({
              data: { data: image.data, mediaType: image.mediaType },
            });

            if (!isReadingResult(outcome)) {
              // The screen names the cause rather than blaming the picture —
              // see `describeUnreadable`.
              patch(index, { state: "failed", message: describeUnreadable(outcome) });
              continue;
            }
            const reading = outcome;

            /*
             * THE FORK. A mark drawing goes to the design index; anything else
             * — a screenshot, a photograph, an article — goes to the register
             * BY NAME, because the IP question in such a picture is written in
             * it as text rather than drawn.
             *
             * Taken before the figurative check, and that order matters: a
             * screenshot is full of pictures and would pass a figurative test,
             * then spend a design search on the layout of a web page.
             */
            if (reading.reading.kind !== "mark") {
              /*
               * The URL fallback uses the search box's own rule, so a domain
               * read off a screenshot resolves to a company exactly as a typed
               * one does. Imported here rather than passed in, so the pure
               * module stays free of the intent parser.
               */
              const { companyFromDomain, registrableDomain } =
                await import("@/services/search-intent");
              const questions = questionsFrom(reading.reading, (url) => {
                const domain = registrableDomain(url);
                return domain ? companyFromDomain(domain) : undefined;
              });

              if (questions.length === 0) {
                patch(index, {
                  state: "done",
                  reading,
                  message:
                    "Bird read this as a screenshot or photograph rather than a mark, and could not read a brand name in it. Nothing was searched — that is a limit of the reading, not a finding about the register.",
                });
                await recordComparisons(0);
                continue;
              }

              patch(index, { state: "searching", reading });
              const holdings = await findMarkHolders({ data: questions });

              patch(index, {
                state: "done",
                reading,
                holdings,
                ...(holdings.length === 0
                  ? {
                      message:
                        "Bird read names in this image but could not search the register for them, so nothing here is a finding about who holds them.",
                    }
                  : {}),
              });
              await recordComparisons(0);
              continue;
            }

            if (!reading.reading.isFigurative || reading.codes.length === 0) {
              patch(index, {
                state: "done",
                reading,
                message: reading.reading.isFigurative
                  ? "USPTO's manual has no code for anything Bird could identify here. That is a gap in the reading, not a finding about the register."
                  : "Bird read this as text with no pictorial element, so there is no design classification to compare. Search the wording instead.",
              });
              await recordComparisons(0);
              continue;
            }

            patch(index, { state: "searching", reading });

            const found = await findByDesignCodes(reading.codes, {
              classes,
              weights: reading.codeWeights,
            });
            if (found.unavailable) {
              patch(index, {
                state: "failed",
                reading,
                message:
                  "Bird's design index could not be reached, so no comparison was made. This is not a finding that nothing similar exists.",
              });
              continue;
            }

            const subject = parseDesignCodes(reading.codes);
            /*
             * Rarity measured across the INDEX, with the shipped sample as a
             * fallback for a deployment whose index has not been counted yet.
             *
             * The shipped one was captured from 1,947 classified marks and
             * records a stylised-lettering code as appearing ONCE — so the
             * ranking treated it as near-unique evidence and put every
             * styled-characters mark at the top. A red numeral in a square came
             * back beside fish logos and paw prints, sharing nothing but "this
             * mark contains characters". The index is the population being
             * searched and is 350 times larger.
             */
            const rarity = codeRarity(
              found.marks.map((m) => parseDesignCodes(m.codes)),
              found.frequency.marks > 0 ? found.frequency : REGISTER_FREQUENCY,
            );

            const candidates = found.marks
              .map((mark): BatchMatch | undefined => {
                const codes = parseDesignCodes(mark.codes);
                if (codes.length === 0) return undefined;

                const codeScore = designSimilarity(subject, codes, rarity);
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
              })
              .filter((c): c is BatchMatch => !!c)
              .sort((a, b) => b.codeScore - a.codeScore);

            if (candidates.length === 0) {
              patch(index, {
                state: "done",
                reading,
                coverage: found.coverage,
                totalMatched: found.totalMatched,
                matches: [],
              });
              await recordComparisons(0);
              continue;
            }

            patch(index, {
              state: "comparing",
              reading,
              coverage: found.coverage,
              totalMatched: found.totalMatched,
              matches: candidates,
            });

            const top = candidates.slice(0, depth);
            const verdicts = await compareLogo({
              data: {
                image: { data: image.data, mediaType: image.mediaType },
                candidates: top.map((c) => ({
                  serialNumber: c.serialNumber,
                  drawingUrl: c.drawingUrl,
                })),
              },
            });

            const byId = new Map(verdicts.map((v) => [v.serialNumber, v]));
            const judged = candidates
              .map((c) => ({ ...c, visual: byId.get(c.serialNumber) }))
              /*
               * Re-ranked by what the pictures show, code score breaking ties.
               *
               * Codes decide what prop LOOKS at; the drawings decide what it
               * shows first. A candidate the comparison could not reach keeps
               * its code-score position rather than sinking — an unrun
               * comparison is missing evidence, not evidence of dissimilarity.
               */
              .sort((a, b) => {
                const av = a.visual?.resemblance;
                const bv = b.visual?.resemblance;
                if (av !== undefined && bv !== undefined)
                  return bv - av || b.codeScore - a.codeScore;
                if (av !== undefined) return -1;
                if (bv !== undefined) return 1;
                return b.codeScore - a.codeScore;
              });

            patch(index, { state: "done", matches: judged });

            // Recorded only once the work actually happened. A search that
            // never reached the model cost nothing and must not cost an
            // allowance.
            await recordComparisons(verdicts.length);
          } catch (error) {
            /*
             * Per row, so one bad image cannot end the batch or leave the
             * remaining rows looking like they were never asked for. Nothing
             * here may leave a row silent: an empty row reads as "nothing
             * matched", which is a finding prop did not make.
             */
            console.error("logo search failed", error);
            patch(index, {
              state: "failed",
              message:
                "This one stopped before it finished. A fault in the retrieval, not a finding about the image.",
            });
          }
        }
      } catch (error) {
        // The ranking module failed to load, or something else outside any one
        // row. Every row that has not finished has to say so.
        console.error("logo batch failed", error);
        setRows((current) =>
          current.map((row) =>
            row.state === "done" || row.state === "failed" || row.state === "skipped"
              ? row
              : {
                  ...row,
                  state: "failed",
                  message: "The search stopped before it finished. A fault in the retrieval.",
                },
          ),
        );
      } finally {
        busy.current = false;
        setRunning(false);
      }
    },
    [patch],
  );

  return { rows, allowance, running, run, reset };
}
