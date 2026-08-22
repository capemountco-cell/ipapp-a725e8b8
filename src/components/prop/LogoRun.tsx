/**
 * Everything between "prop has your images" and "here is what it found".
 *
 * Shared by the register page's logo panel and the home page's universal input,
 * because both reach the same place: a set of staged images, a class filter, a
 * consent step, a run button and one result per image. Two copies of this
 * drifted the moment there were two — the comparison depth, the allowance
 * wording and the consent text all have to be right in both.
 *
 * TWO THINGS IT OWES THE READER BEFORE THE BUTTON:
 *
 * 1. **Where the image goes.** An uploaded logo may be an unreleased brand, and
 *    this is the only place in prop that transmits something a user supplied
 *    rather than retrieving a public record. Consent is a step, not a footnote.
 * 2. **What the run will cost.** Each image spends a metered read plus one call
 *    per comparison, so a twenty-image drop states its size in advance.
 */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LogoResults } from "@/components/prop/LogoResults";
import { compareDepth, useLogoBatch } from "@/hooks/use-logo-batch";
import { useSourceStatus } from "@/hooks/use-ip-data";
import type { FileIntent } from "@/services/file-intent";
import { describeRecipients } from "@/services/live/vision";

/** `035, 43` from the box to the `["035","043"]` the index stores. */
function parseClassInput(value: string): string[] {
  return value
    .split(/[,\s]+/)
    .map((part) => part.trim().padStart(3, "0"))
    .filter((part) => /^\d{3}$/.test(part));
}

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
  const recipients = describeRecipients(sourceStatus?.visionProviders ?? []);

  /*
   * A new drop is a new question. Leaving the previous run's rows on screen
   * beside a different set of thumbnails would present one image's finding as
   * another's — the single worst confusion this panel could produce.
   */
  const { reset } = batch;
  useEffect(() => reset(), [dropped, reset]);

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
          The consent step. This is the one place in prop that transmits
          something the user supplied rather than retrieving a public record,
          and an unreleased brand leaving their control is a decision they get
          to make explicitly rather than discover afterwards.
        */}
        {/*
          The recipients are NAMED, from the live configuration rather than
          from a constant in this file. This sentence was hard-coded to one
          vendor and became untrue the moment the chain changed — a consent
          notice naming the wrong company is worse than a vague one, because it
          is a specific false assurance about where someone's unreleased brand
          went.
        */}
        <p className="rounded-md bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
          Running this sends {images.length === 1 ? "your image" : `all ${images.length} images`} to{" "}
          {recipients} to be described and compared. {images.length === 1 ? "It is" : "They are"}{" "}
          not stored by prop. Registered drawings are fetched from USPTO. Do not upload artwork you
          cannot share with a third party.
        </p>

        <Button
          type="button"
          disabled={batch.running}
          onClick={() => void batch.run(images, parseClassInput(classes))}
        >
          {batch.running ? <Loader2 aria-hidden className="mr-2 size-4 animate-spin" /> : null}
          {batch.running
            ? "Working…"
            : images.length === 1
              ? "Check this logo"
              : `Check ${images.length} logos`}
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
          The per-browser count, described as what it is. Its key lives in this
          browser and clearing it resets the count, so presenting it as a hard
          limit would be a claim prop cannot back. The ceiling that actually
          bounds the spend is global and enforced in the database.
        */}
        {batch.allowance?.allowed ? (
          <p className="text-xs text-muted-foreground">
            <span className="num">
              {Math.max(0, batch.allowance.clientLimit - batch.allowance.clientUsed)}
            </span>{" "}
            of <span className="num">{batch.allowance.clientLimit}</span> logo checks left from this
            browser today. No account needed — reading an image costs a metered request, so prop
            caps the shared daily total rather than asking you to sign in.
          </p>
        ) : null}
      </div>

      <LogoResults rows={batch.rows} />
    </>
  );
}
