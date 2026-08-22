/**
 * Drag a logo in; see the registered marks it resembles.
 *
 * WHAT THIS SCREEN IS CAREFUL ABOUT, in order of how much damage getting it
 * wrong would do:
 *
 * 1. **It reports a finding, never a verdict.** It shows both drawings, what
 *    they have in common, and the codes a USPTO examiner assigned to each. It
 *    never says a mark is too close to file, that anyone would be confused, or
 *    that anything infringes — those turn on goods, trade channels and mark
 *    strength under a multi-factor legal test, on evidence prop does not hold.
 *    A reader draws the conclusion; prop lays out the evidence.
 * 2. **It says where the image goes before it goes.** An uploaded logo may be
 *    an unreleased brand, and this is the only place in prop that transmits
 *    something a user supplied. Consent is a step, not a footnote.
 * 3. **It states its denominator.** prop searches its own index of the
 *    register, which is always partial. An empty result means "nothing in the
 *    indexed set", never "nothing registered".
 */
import { useCallback, useRef, useState } from "react";
import { ImageUp, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Panel, SectionHeading } from "@/components/prop/primitives";
import { cn } from "@/lib/utils";
import { useLogoSearch, type LogoCandidate } from "@/hooks/use-logo-search";
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/services/live/logo-vision";
import { describeCode } from "@/services/live/design-codes";

/** Reads a dropped file into the base64 the API takes. */
function readFile(file: File): Promise<{ data: string; mediaType: string; preview: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("unreadable"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      // A data URL is "data:<type>;base64,<payload>" — the API wants only the
      // payload, and the preview wants the whole thing.
      const comma = result.indexOf(",");
      resolve({
        data: comma >= 0 ? result.slice(comma + 1) : "",
        mediaType: file.type,
        preview: result,
      });
    };
    reader.readAsDataURL(file);
  });
}

function CodeChip({ code, tone }: { code: string; tone: "own" | "shared" | "weak" }) {
  const name = describeCode(code);
  return (
    <span
      title={name}
      className={cn(
        "num rounded border px-1.5 py-px text-[11px] leading-relaxed",
        tone === "own" && "border-primary/35 text-primary",
        tone === "shared" && "border-positive/45 bg-positive/8 font-medium text-positive",
        tone === "weak" && "border-border text-muted-foreground",
      )}
    >
      {code}
    </span>
  );
}

function Drawing({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-1",
        className,
      )}
    >
      {failed ? (
        <span className="px-1 text-center text-[10px] leading-tight text-muted-foreground">
          No drawing published
        </span>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain mix-blend-multiply"
        />
      )}
    </div>
  );
}

function MatchRow({ match, preview }: { match: LogoCandidate; preview: string }) {
  return (
    <li className="border-t border-border py-3 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-3">
        <Drawing src={preview} alt="The uploaded logo" className="size-16" />
        <span aria-hidden className="self-center text-xs text-muted-foreground">
          vs
        </span>
        <Drawing
          src={match.drawingUrl}
          alt={`Registered drawing for ${match.wordMark ?? match.serialNumber}`}
          className="size-16"
        />

        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-sm font-medium text-foreground">
            {match.wordMark ?? "Design only — no word mark"}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {match.ownerName ?? "Owner not recorded"} ·{" "}
            <span className="num">{match.serialNumber}</span>
            {match.status ? ` · ${match.status}` : ""}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {match.shared.section.map((code) => (
              <CodeChip key={code} code={code} tone="shared" />
            ))}
            {match.shared.division.map((code) => (
              <CodeChip key={code} code={code} tone="weak" />
            ))}
          </div>
        </div>

        {match.visual ? (
          <div className="shrink-0 text-right">
            <span className="display block text-xl text-primary">
              {match.visual.resemblance.toFixed(2)}
            </span>
            <span className="label-eyebrow">look alike</span>
          </div>
        ) : null}
      </div>

      {match.visual && match.visual.sharedTraits.length > 0 ? (
        <div className="mt-2 pl-3 text-xs leading-relaxed">
          <p className="text-foreground">
            <span className="text-muted-foreground">Both show:</span>{" "}
            {match.visual.sharedTraits.join("; ")}
          </p>
          {match.visual.differences.length > 0 ? (
            <p className="mt-1 text-muted-foreground">
              Differ: {match.visual.differences.join("; ")}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const STEP_LABEL = {
  reading: "Reading the image…",
  searching: "Searching prop's design index…",
  comparing: "Comparing drawings side by side…",
} as const;

export function LogoSearch() {
  const search = useLogoSearch();
  const [preview, setPreview] = useState<string>("");
  const [file, setFile] = useState<{ data: string; mediaType: string } | undefined>();
  const [problem, setProblem] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const [classes, setClasses] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const accept = useCallback(async (chosen: File | undefined) => {
    setProblem("");
    if (!chosen) return;

    if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(chosen.type)) {
      setProblem("That file type cannot be read. Use a PNG, JPEG, GIF or WebP.");
      return;
    }
    if (chosen.size > MAX_IMAGE_BYTES) {
      setProblem(
        `That image is ${(chosen.size / 1_000_000).toFixed(1)} MB. The limit is ${(MAX_IMAGE_BYTES / 1_000_000).toFixed(1)} MB.`,
      );
      return;
    }

    const read = await readFile(chosen).catch(() => undefined);
    if (!read?.data) {
      setProblem("That file could not be read.");
      return;
    }
    setPreview(read.preview);
    setFile({ data: read.data, mediaType: read.mediaType });
  }, []);

  const busy =
    search.step === "reading" || search.step === "searching" || search.step === "comparing";

  return (
    <Panel>
      <SectionHeading
        title="Check a logo against the register"
        hint="Drop an image and prop finds registered marks classified under the same design elements."
      />

      {/*
        A div with drag handlers and no keyboard role, deliberately. Dragging is
        a pointer-only gesture with no keyboard equivalent to expose, so giving
        this a button role would announce an interaction a keyboard user cannot
        perform. The real control is the button and file input inside it, which
        reach the same place.
      */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void accept(event.dataTransfer.files[0]);
        }}
        className={cn(
          "spring-snappy rounded-lg border border-dashed transition-colors",
          // Tall while empty, so the target is easy to hit; compact once an
          // image is in, because the drop zone is no longer the thing to look at.
          preview ? "p-3" : "p-6 text-center",
          dragging ? "border-primary bg-accent" : "border-border-strong",
        )}
      >
        {preview ? (
          <div className="flex flex-wrap items-center gap-4 text-left">
            <Drawing src={preview} alt="The logo you uploaded" className="size-24" />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setPreview("");
                setFile(undefined);
                search.reset();
              }}
            >
              <X aria-hidden className="mr-1 size-3.5" />
              Choose a different image
            </Button>
          </div>
        ) : (
          <>
            <ImageUp aria-hidden className="mx-auto size-7 text-muted-foreground" />
            <p className="mt-2 text-sm text-foreground">Drag a logo here, or</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => inputRef.current?.click()}
            >
              Choose an image
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              PNG, JPEG, GIF or WebP, up to{" "}
              <span className="num">{(MAX_IMAGE_BYTES / 1_000_000).toFixed(1)}</span> MB.
            </p>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          className="sr-only"
          aria-label="Logo image to check"
          onChange={(event) => void accept(event.target.files?.[0])}
        />
      </div>

      {problem ? (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {problem}
        </p>
      ) : null}

      {file ? (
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
            and an unreleased brand leaving their control is a decision they
            get to make explicitly rather than discover afterwards.
          */}
          <p className="rounded-md bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            Running this sends your image to Anthropic&rsquo;s API to be described and compared. It
            is not stored by prop. Registered drawings are fetched from USPTO. Do not upload artwork
            you cannot share with a third party.
          </p>

          <Button
            type="button"
            disabled={busy}
            onClick={() =>
              void search.run(
                file,
                classes
                  .split(/[,\s]+/)
                  .map((c) => c.trim().padStart(3, "0"))
                  .filter((c) => /^\d{3}$/.test(c)),
              )
            }
          >
            {busy ? <Loader2 aria-hidden className="mr-2 size-4 animate-spin" /> : null}
            {busy ? "Working…" : "Check this logo"}
          </Button>

          {/*
            The per-browser count, described as what it is. Its key lives in
            this browser and clearing it resets the count, so presenting it as
            a hard limit would be a claim prop cannot back. The ceiling that
            actually bounds the spend is global and enforced in the database.
          */}
          {search.allowance?.allowed ? (
            <p className="text-xs text-muted-foreground">
              <span className="num">
                {Math.max(0, search.allowance.clientLimit - search.allowance.clientUsed)}
              </span>{" "}
              of <span className="num">{search.allowance.clientLimit}</span> logo checks left from
              this browser today. No account needed — reading an image costs a metered request, so
              prop caps the shared daily total rather than asking you to sign in.
            </p>
          ) : null}
        </div>
      ) : null}

      {busy ? (
        <p className="mt-4 text-sm text-muted-foreground" role="status">
          {STEP_LABEL[search.step as keyof typeof STEP_LABEL]}
        </p>
      ) : null}

      {search.message ? (
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{search.message}</p>
      ) : null}

      {search.reading && search.step === "done" ? (
        <div className="mt-4 rounded-md bg-muted/40 p-3">
          <p className="label-eyebrow">What prop read, and how USPTO codes it</p>
          <ul className="mt-1.5 space-y-1">
            {search.reading.elements.map((element) => (
              <li key={element.term} className="text-xs leading-relaxed">
                <span className="font-medium text-foreground">{element.term}</span>{" "}
                <span className="text-muted-foreground">({element.confidence})</span>
                {element.hits.length > 0 ? (
                  <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
                    {element.hits.map((hit) => (
                      <CodeChip key={hit.code} code={hit.code} tone="own" />
                    ))}
                  </span>
                ) : (
                  <span className="ml-1 text-muted-foreground">
                    — no code in USPTO&rsquo;s manual
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            prop describes the picture in plain words; every code comes back from USPTO&rsquo;s own
            Design Search Code Manual. If a word above is wrong, the codes under it are the ones to
            discount.
          </p>
        </div>
      ) : null}

      {search.candidates.length > 0 ? (
        <ul className="mt-4">
          {search.candidates.slice(0, 10).map((match) => (
            <MatchRow key={match.serialNumber} match={match} preview={preview} />
          ))}
        </ul>
      ) : null}

      {search.step === "done" && search.coverage ? (
        <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
          Searched <span className="num text-foreground">{search.coverage.classified}</span>{" "}
          design-classified marks in prop&rsquo;s index
          {search.coverage.classes.length > 0
            ? ` for class ${search.coverage.classes.join(", ")}`
            : ""}
          {search.coverage.refreshedAt
            ? `, last refreshed ${search.coverage.refreshedAt.slice(0, 10)}`
            : ""}
          . That index is a partial copy of the register, so nothing here rules out a mark it has
          not reached. This is a comparison of appearance and classification only — not advice on
          whether a mark can be registered, and not a determination that anything infringes.
        </p>
      ) : null}
    </Panel>
  );
}
