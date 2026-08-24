/**
 * Everything between "prop has your images" and "here is what it found".
 *
 * Shared by the register page's logo panel and the home page's universal input,
 * because both reach the same place: a set of staged images, a class filter and
 * one result per image. Two copies of this drifted the moment there were two —
 * the comparison depth, the allowance wording and the disclosure all have to be
 * right in both.
 *
 * THE DROP RUNS THE SEARCH. There is no button to press first: someone who
 * drops a logo on a panel headed "check this logo against the register" has
 * already said what they want, and a confirmation step was one more thing
 * between them and it. The button that remains re-runs against a narrower set
 * of classes, which is what the box above it is for.
 *
 * TWO THINGS IT STILL OWES THE READER:
 *
 * 1. **Where the image goes.** An uploaded logo may be an unreleased brand, and
 *    this is the only place in prop that transmits something a user supplied
 *    rather than retrieving a public record. The sentence naming the recipients
 *    is therefore the FIRST thing in the panel, not something under a button
 *    nobody presses any more.
 * 2. **What the run will cost.** Each image spends a metered read plus one call
 *    per comparison, so a twenty-image drop states its size.
 */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LogoResults } from "@/components/prop/LogoResults";
import { compareDepth, useLogoBatch } from "@/hooks/use-logo-batch";
import { useSourceStatus } from "@/hooks/use-ip-data";
import type { FileIntent } from "@/services/file-intent";
import { parseNiceClasses } from "@/services/live/design-codes";

export function LogoRun({ dropped }: { dropped: FileIntent }) {
  const batch = useLogoBatch();
  const [classes, setClasses] = useState("");
  const images = dropped.images;

  /*
   * Whether reading an image is configured at all.
   *
   * `isPlaceholderData` is load-bearing, not defensive. `UNCONFIGURED_STATUS`
   * is the placeholder while the check is in flight and reports every source as
   * off — gating on the value alone would tell a correctly-configured
   * deployment its logo search was unavailable for the first few hundred
   * milliseconds. prop refuses only when it KNOWS the source is off; an
   * unfinished check is not evidence a source is down.
   */
  const { data: sourceStatus, isPlaceholderData } = useSourceStatus();
  const visionOff = !isPlaceholderData && sourceStatus?.logoVision === false;

  /*
   * A new drop is a new question. Leaving the previous run's rows on screen
   * beside a different set of thumbnails would present one image's finding as
   * another's — the single worst confusion this panel could produce.
   */
  const { reset, run } = batch;
  useEffect(() => reset(), [dropped, reset]);

  /*
   * THE DROP IS THE INSTRUCTION. Nobody drops a logo onto a page called "check
   * this logo against the register" and then wants to be asked again; the
   * second click was a step between someone and the thing they came for.
   *
   * The consent it used to carry does not disappear, it MOVES: the sentence
   * naming who receives the image now sits above the drop rather than between
   * the drop and the run, so the act that transmits is the one the reader takes
   * knowingly. That is the same guarantee in a better place — an unreleased
   * brand still never leaves without its owner reading where it goes.
   *
   * Gated on the source check, and that gate is load-bearing: firing while
   * `isPlaceholderData` is true would run against `UNCONFIGURED_STATUS`, which
   * reports every source as off. It waits for a real answer, then goes.
   *
   * The class box stays, and stays optional — narrowing after a first look is
   * the normal way to use it, and re-running is one click.
   */
  const autoRunKey = isPlaceholderData || visionOff ? undefined : dropped;
  useEffect(() => {
    if (!autoRunKey || autoRunKey.images.length === 0) return;
    void run(autoRunKey.images, []);
    // `run` is stable and `classes` is deliberately absent: this fires once for
    // a drop, not again on every keystroke in the class box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunKey, run]);

  if (images.length === 0) return null;

  /*
   * Said before anything is spent, not discovered after.
   *
   * The allowance is claimed BEFORE the read, so running here would take one of
   * the visitor's checks for a call that cannot succeed — and the row would
   * then say "prop could not read this image", pointing at their picture rather
   * than at the deployment. This is the not-checked rule: a source that is not
   * configured is reported as unconfigured, never as a finding.
   */
  if (visionOff) {
    return (
      <div className="mt-4 rounded-md border border-warning/30 bg-warning/8 p-3 text-xs leading-relaxed text-warning-foreground">
        <p>
          Reading an image needs a vision credential, and this deployment has none set. Nothing was
          run and nothing was spent — this says the logo search is switched off here, not that your
          {images.length === 1 ? " image" : " images"} could not be read.
        </p>
        <p className="mt-1.5">
          Every other search on prop is unaffected: the registers need no credential for this.
        </p>
      </div>
    );
  }

  return (
    <>
      {/*
        What the drop could not take, named rather than dropped silently. A
        truncated batch that looks complete is the failure to avoid here.
      */}
      {dropped.skipped.length > 0 ? (
        <div className="mt-3 rounded-md border border-warning/30 bg-warning/8 p-3 text-xs leading-relaxed text-warning-foreground">
          <p>
            <span className="num font-medium">{dropped.skipped.length}</span> entr
            {dropped.skipped.length === 1 ? "y was" : "ies were"} not taken:{" "}
            {dropped.skipped.slice(0, 5).join(", ")}
            {dropped.skipped.length > 5 ? ` and ${dropped.skipped.length - 5} more` : ""}.
          </p>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        {/*
          FIRST, because the search now starts on the drop. The disclosure has
          to be the thing a reader meets, not something they find under a
          button they no longer press.

          IT STATES WHAT HAPPENS AND NAMES NOBODY. This sentence used to carry
          the vendor labels, read live off the configuration. prop does not tell
          anybody which companies it is built on — so what survives is every
          fact a reader needs in order to decide: the image LEAVES prop, it goes
          to a third party, it is not stored, and artwork that cannot be shared
          outside should not be dropped here. Which company sits behind that
          changes nothing about the decision.
        */}
        <p className="rounded-md bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
          {images.length === 1 ? "Your image is sent" : `All ${images.length} images are sent`}{" "}
          outside prop, to a third-party service, to be described and compared.{" "}
          {images.length === 1 ? "It is" : "They are"} not stored by prop. Registered drawings are
          fetched from the USPTO register. Do not upload artwork you cannot share with a third
          party.
        </p>

        <div>
          <label htmlFor="logo-classes" className="label-eyebrow block">
            Nice classes to search (optional)
          </label>
          <input
            id="logo-classes"
            value={classes}
            onChange={(event) => setClasses(event.target.value)}
            placeholder="035, 043"
            className="num mt-1 w-full min-w-0 rounded-md border border-border bg-background px-3 py-1.5 text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Narrows the search to the classes you would file in. Leave empty to search every class
            prop has indexed.
          </p>
        </div>

        {/*
          Not the way a search STARTS any more — the drop does that. This is for
          running it again against a narrower set of classes, which is how
          someone uses the box above after seeing a first answer.
        */}
        <Button
          type="button"
          variant="outline"
          disabled={batch.running}
          onClick={() => void batch.run(images, parseNiceClasses(classes))}
        >
          {batch.running ? <Loader2 aria-hidden className="mr-2 size-4 animate-spin" /> : null}
          {batch.running ? "Working…" : classes.trim() ? "Search these classes" : "Search again"}
        </Button>

        {/*
          What the run will cost, before it runs. A reader deciding whether to
          drop twenty deserves that figure in advance rather than afterwards.
        */}
        {images.length > 1 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Each image is read and compared on its own, so this is{" "}
            <span className="num">{images.length}</span> searches. The closest{" "}
            <span className="num">{compareDepth(images.length)}</span> indexed marks per image get
            the side-by-side look.
          </p>
        ) : null}

        {/*
          NO ALLOWANCE LINE. There is no per-browser cap during the beta, so
          there is no count to report — and a sentence about limits on a screen
          that does not limit anything is just noise in front of the thing the
          reader came to do. The database keeps a global backstop against a
          runaway bill, which is deliberately invisible: a ceiling nobody
          reaches is not a fact a reader needs, and it announces itself if it
          is ever actually hit.
        */}
      </div>

      <LogoResults rows={batch.rows} />
    </>
  );
}
