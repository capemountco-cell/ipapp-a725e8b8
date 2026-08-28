import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type {
  AssetStatus,
  Confidence,
  SourceMode,
  SourceProvenance,
  StatusBucket,
} from "@/domain/types";
import { cn } from "@/lib/utils";
import { bucketForStatus } from "@/services/normalize";

/**
 * The name, set in the display serif.
 *
 * IT WAS A LOWERCASE GROTESQUE AND IT IS A SERIF NOW, which is the one place
 * the type pairing states the brand rather than serving it. The same face
 * carries a mark's own words everywhere else in the product — a mark IS a name,
 * and so is this — so the wordmark belongs to the same family as the thing it
 * is a research tool for.
 */
export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("display text-brand", className)}>Bird</span>;
}

/**
 * The mark: a bird, drawn rather than lettered.
 *
 * It sits BESIDE the wordmark in the masthead and never inside it, because the
 * hero prints the name at 60px in the middle of the screen and a glyph at that
 * size would be a second logo rather than a mark. Stroke-based on a 20px grid,
 * so it recolours with `currentColor` and stays sharp at 16px.
 */
export function BirdGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className={cn("size-5 shrink-0 text-brand", className)}
    >
      <path
        d="M3 12.5c0-3.6 2.6-6.5 6-6.5 1.6 0 2.7.5 3.7 1.4L17 4.6l-1 3.6c.6 1 .9 2.1.9 3.3 0 3.4-2.8 5.5-6 5.5H3.6c-.4 0-.6-.4-.4-.7L5 14"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12.4" cy="9.1" r="0.95" fill="currentColor" />
    </svg>
  );
}

const SOURCE_BADGE: Record<SourceMode, { label: string; className: string; title: string }> = {
  live: {
    label: "live records",
    className: "border-positive/50 bg-positive/15 text-positive-foreground",
    title: "Every record shown here was retrieved from a live register.",
  },
  // Neither of the following can occur while prop has no non-live source. They
  // stay because `isDemo` is the enforcement point for anything that is not a
  // fresh retrieval — a cache or an offline mode would land here, and a silent
  // fallthrough would present such a record as freshly retrieved.
  demo: {
    label: "not live",
    className: "border-warning/40 bg-warning/10 text-warning-foreground",
    title: "These records did not come from a live register retrieval.",
  },
  mixed: {
    label: "mixed sources",
    className: "border-border-strong bg-secondary text-foreground",
    title:
      "Some records here came from a live register and some did not. Check each record's contributing sources.",
  },
};

export function SourceBadge({
  provenance,
  className,
}: {
  provenance: SourceProvenance;
  className?: string;
}) {
  /*
    A BADGE THAT IS TRUE OF EVERY RECORD DISTINGUISHES NOTHING.
    "LIVE RECORDS" sat under every profile heading in the green that means
    REGISTERED — and there is no seeded dataset, so it was never telling a
    reader anything they could act on or contrast with. It is § Live sources
    rule 4 read backwards: the rule is that a source which is NOT a fresh
    retrieval must label itself, not that a fresh one must announce it.

    Nothing about the enforcement changes. `summarizeProvenance` still counts
    the records, `isDemo` is still the field a cache or an offline mode would
    have to set, and the two badges that would then appear still render. Only
    the case that says nothing is silent.
  */
  if (provenance.mode === "live") return null;

  const badge = SOURCE_BADGE[provenance.mode];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-lg border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]",
        badge.className,
        className,
      )}
      title={
        provenance.mode === "mixed"
          ? `${badge.title} ${provenance.liveRecords} live, ${provenance.demoRecords} demo.`
          : badge.title
      }
    >
      {badge.label}
    </span>
  );
}

/**
 * The standing research disclaimer. Shown on every screen that presents
 * quantified output.
 *
 * The provenance sentence is driven by counted records, so it can never claim
 * an origin the records contradict.
 */
export function ResearchDisclaimer({
  provenance,
  className,
}: {
  provenance?: SourceProvenance | undefined;
  className?: string;
}) {
  const origin =
    provenance && provenance.demoRecords > 0
      ? `${provenance.liveRecords} of ${provenance.liveRecords + provenance.demoRecords} records shown came from a live register retrieval; the rest did not.`
      : "Records shown were retrieved from live registers and may lag the register itself.";

  return (
    <p className={cn("text-xs leading-relaxed text-muted-foreground", className)}>
      General research output based on available records. Not a legal opinion, not a determination
      of ownership or validity, and not a substitute for advice from a qualified attorney. {origin}
    </p>
  );
}

/**
 * The same disclosure, compressed to one line with the detail one tap away.
 *
 * The landing page has to stay quiet — but "quiet" cannot mean dropping what
 * prop does and does not search, because on an empty screen that is the only
 * thing standing between a coverage gap and a reader's assumption. So the
 * headline sentence is always visible and the specifics expand.
 */
export function CoverageNote({
  status,
  className,
}: {
  status: { usptoPatents: boolean; notes: string[] };
  className?: string;
}) {
  return (
    <details className={cn("group text-xs text-muted-foreground", className)}>
      <summary className="cursor-pointer list-none text-center transition-colors hover:text-foreground">
        {status.usptoPatents
          ? "US trademarks and patents, live from USPTO."
          : "US trademarks, live from USPTO. Patents unavailable just now."}{" "}
        <span className="underline decoration-border underline-offset-4 group-open:hidden">
          What is covered
        </span>
        <span className="hidden underline decoration-border underline-offset-4 group-open:inline">
          Show less
        </span>
      </summary>
      <ul className="mx-auto mt-3 max-w-xl list-disc space-y-1.5 pl-4 text-left leading-relaxed">
        {status.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </details>
  );
}

/**
 * Up-front disclosure for screens that show no records of their own and so
 * cannot derive provenance from what is in front of the user.
 */
export function SourceDisclosure({
  status,
  className,
}: {
  status: { usptoPatents: boolean; notes: string[] };
  className?: string;
}) {
  // Patents are the one source that needs a credential. When it is missing the
  // gap is real and worth flagging: nothing fills it.
  const incomplete = !status.usptoPatents;

  return (
    <div
      className={cn(
        "rounded-md border p-3 text-xs leading-relaxed",
        incomplete
          ? "border-warning/30 bg-warning/10 text-warning-foreground"
          : "border-border bg-surface text-muted-foreground",
        className,
      )}
    >
      <strong className="font-semibold">
        {incomplete ? "Partial coverage." : "Live register data."}
      </strong>{" "}
      {incomplete
        ? "Trademarks are live; the patent register could not be reached, so no patent records were retrieved. Anything missing below is a gap in coverage, not a finding. Nothing here is legal advice."
        : "Every record shown was retrieved from a register and links back to it. Anything missing below is a gap in coverage, not a finding. Nothing here is legal advice."}
      {status.notes.length ? (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
          {status.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * The chip's LOOK, keyed on the bucket alone.
 *
 * Split out because two callers hold different halves of the same fact. A
 * record knows its precise normalized status (`registered`, `allowed`); a
 * landscape row has only the bucket, because that is all a term search
 * resolves. Both draw the same chip, and having drawn it twice is how the
 * colours would come apart — the codebase has already paid for that with two
 * logo runners and two copies of the saved lists.
 */
export function BucketPill({
  bucket,
  label,
  title,
  className,
}: {
  bucket: StatusBucket;
  label: string;
  title?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-medium capitalize",
        /*
          Stronger fills than the other chips carry. Registered and pending are
          the two states a reader is actually scanning for, and a 10% wash of
          any hue reads as "a faintly tinted grey pill" — which is how a green
          one and a yellow one ended up telling each other apart only by their
          text. The dot below carries the tone at full strength.
        */
        bucket === "active" && "border-positive/55 bg-positive/18 text-positive-foreground",
        bucket === "pending" && "border-warning/60 bg-warning/25 text-warning-foreground",
        /*
          Dead is a NEUTRAL near-black, and `--dead` rather than `--foreground`
          — the two were the same value, so the status and the body text around
          it were literally one colour. It has no hue to carry, so the text is
          the swatch, and a settled terminal state is a definite fact: the
          strongest value on the surface says that where grey said "nothing
          here".
        */
        bucket === "inactive" && "border-border bg-muted text-dead-foreground",
        // Dashed AND muted: "we could not tell" must not look like "dead".
        // Black now means dead, so undetermined takes the weight it left.
        bucket === "undetermined" &&
          "border-dashed border-border-strong bg-surface text-undetermined-foreground",
        className,
      )}
      title={title}
    >
      <span
        aria-hidden
        className={cn(
          /*
            THE DOT CARRIES THE TONE AT FULL STRENGTH, AND `swatch` IS WHAT
            LETS IT. At 6px a bright amber on a pale amber wash has almost no
            boundary of its own; the ink hairline draws one, which is the same
            rule that lets `--warning` be a real amber at all. Undetermined is
            hatched rather than filled — a channel neither greyscale nor colour
            blindness can take away.
          */
          "swatch size-1.5 rounded-full",
          bucket === "active" && "bg-positive",
          bucket === "pending" && "bg-warning",
          bucket === "inactive" && "bg-dead",
          bucket === "undetermined" && "bg-undetermined [--swatch-ring:var(--ring-undetermined)]",
        )}
      />
      {label}
    </span>
  );
}

export function StatusPill({ status, className }: { status: AssetStatus; className?: string }) {
  const bucket = bucketForStatus(status);
  return (
    <BucketPill
      bucket={bucket}
      label={status === "unknown" ? "status undetermined" : status}
      title={
        bucket === "undetermined"
          ? `Register status could not be resolved (${status})`
          : `Normalized status: ${status} (${bucket})`
      }
      className={className}
    />
  );
}

export function ConfidencePill({ level, className }: { level: Confidence; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium capitalize",
        level === "high" && "border-border-strong bg-secondary text-foreground",
        level === "medium" && "border-border bg-muted text-muted-foreground",
        level === "low" && "border-destructive/25 bg-destructive/8 text-destructive",
        className,
      )}
      title="Source confidence: how many registers corroborate this record and whether they agree on the owner."
    >
      {level} source confidence
    </span>
  );
}

/**
 * A track with one raised selected segment.
 *
 * Preferred over an underlined tab row because it reads as a choice between
 * two views of the same thing rather than as navigation to somewhere else —
 * which is what switching between an overview and its underlying records is.
 */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
  fill = false,
}: {
  value: T;
  /**
   * `count` is optional and `undefined` is NOT zero: an option whose register
   * was never searched carries no number, because a `0` there would report an
   * unasked register as an empty one.
   */
  options: ReadonlyArray<{ value: T; label: string; count?: number | undefined }>;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  /**
   * Each option takes an equal share of the full width, and the control grows
   * to a thumb-sized 52px. For a control that IS the choice on the screen —
   * log in or sign up — rather than a switch between views of something else.
   */
  fill?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        /*
          A SEGMENTED CONTROL IS A PILL, AND THAT IS NOT THE LOZENGE § One
          radius FORBIDS.

          The radius sweep took `rounded-full` off thirteen chips, badges and
          buttons that were wearing it as a SHAPE, and took it off this too —
          which was one too far. A track holding a selection that MOVES along
          it is the one control whose outline is doing a job: the ends say the
          row is a closed set, and the moving tile reads as sliding within it
          rather than as three buttons that happen to touch. It is also the
          only shape the landing search bar's own pill sits happily above.

          The carve-out is the TRACK and its tile, never a chip or a badge.
        */
        "items-center gap-1 rounded-full bg-secondary",
        /*
          A FILLED CONTROL MATCHES THE SEARCH BAR IT SITS UNDER, AND THE HEIGHT
          IS SET BY THE TRACK RATHER THAN THE BUTTON. 44px buttons inside 8px
          of padding and a 2px border came to 54 against the bar's 48 — six
          pixels, which a pill this wide reads as more, and the control looked
          vast beside the thing it belongs to.

          Dropping the border and halving the inset gets 44 + 4 = 48 exactly,
          with the buttons still at the 44px target the rest of the app uses.
          The pill still reads as inset because the track is a FILL: an outline
          was never what said "these are segments of one control".
        */
        fill ? "flex w-full p-0.5" : "inline-flex border border-border p-1",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "spring-snappy rounded-full transition-[color,background-color,box-shadow,transform] active:scale-[0.97]",
              fill ? "h-11 flex-1 text-[15px]" : "px-3.5 py-1.5 text-sm",
              selected
                ? "bg-card font-medium text-foreground shadow-panel"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            {/*
              A COUNT ONLY WHERE A SEARCH ACTUALLY RETURNED.
              `undefined` is not zero — an option whose register was never
              asked draws no number at all, because "Patents 0" would report a
              register Bird did not search as one that came back empty, which
              is § Live sources rule 6 broken on the control that chooses what
              to search.
            */}
            {option.count === undefined ? null : (
              <span
                className={cn(
                  "num ml-1.5 text-[13px] font-medium",
                  selected ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A short fact about the subject of the page.
 *
 * Quiet by design — a chip carries a jurisdiction or an alias, not a status.
 * `SourceBadge` and the status chips are the loud ones and keep their own
 * colour; this is the neutral shape the rest of them are variations on.
 */
export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center truncate rounded-lg border border-border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SectionHeading({
  title,
  hint,
  action,
  as: Tag = "h2",
}: {
  title: string;
  /*
    Explicitly `| undefined`, as the domain types are: under
    `exactOptionalPropertyTypes` a caller computing a conditional hint has to
    spread it in rather than pass `undefined`, and that is noise in JSX for a
    prop whose absence and emptiness mean the same thing.
  */
  hint?: string | undefined;
  action?: ReactNode | undefined;
  as?: "h2" | "h3";
}) {
  return (
    /*
      A HEADING GETS A HAIRLINE OF THE TRIM AND REAL SPACE UNDER IT. The trim is
      the reference's `--COLOR-ACCENT` doing the one job it does there: an edge,
      never a fill. See `--trim` in `styles.css` for why it can be nothing else.
    */
    <div className="mb-5 flex items-baseline justify-between gap-3.5 border-b border-trim/45 pb-3.5">
      <div>
        {/*
          A SECTION HEADING IS SET IN THE DISPLAY SERIF, WHICH IS WHAT THE
          CANVAS DRAWS AND WHAT THE REFERENCE DOES.

          It was 15px sans semibold — a label rather than a heading, and on a
          page whose sections are now separated by 60px of space with one gold
          hairline apiece, a label is not enough weight to anchor one. § Design
          puts the serif on MARKS AND TITLES, and a section title is a title:
          the same face that sets a mark's own words sets the name of the
          region holding them.

          24px against the 15px body, which is the step the canvas measured —
          large enough to lead a section without competing with the display
          figure inside it.
        */}
        <Tag className="display text-2xl leading-none text-foreground">{title}</Tag>
        {hint ? <p className="mt-2 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

/**
 * `min-w-0` is load-bearing, not decoration. A grid or flex item defaults to
 * `min-width: auto`, which refuses to shrink below its content — so one long
 * unbroken string inside a card widens the column, then the page, and the whole
 * layout scrolls sideways. Every Panel is a grid item somewhere; this is the
 * one place to stop it.
 */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        /*
          THE ROOM IS THE POINT, AND IT IS SET HERE ONCE. A panel is the unit
          every screen is built out of, so its padding is the app's rhythm: 24px
          on a phone and 28px above it, against the 16/20 it carried before.
          Everything downstream — a record's sections, a landscape's rows, the
          operator's figures — gets the same air without touching a file.
        */
        "min-w-0 rounded-lg border border-border bg-card p-6 shadow-panel sm:p-7",
        className,
      )}
    >
      {children}
    </section>
  );
}

/**
 * A panel whose body folds away.
 *
 * The profile stacks ten of these, which on a phone ran to roughly nine
 * thousand pixels — every supporting breakdown demanding the same attention as
 * the headline numbers. Folding the supporting ones shortens the page without
 * removing anything: `meta` keeps the contents legible while closed, so
 * collapsing is a deferral rather than a disappearance.
 *
 * Closed panels are hidden, never unmounted, so a printed report still carries
 * every section regardless of what was open on screen.
 *
 * Deliberately not a `<details>`: a closed one does not print, and the printed
 * report is a deliverable here.
 */
export function CollapsiblePanel({
  title,
  hint,
  meta,
  defaultOpen = true,
  onOpenChange,
  className,
  headingLevel = 2,
  flush = false,
  children,
}: {
  title: ReactNode;
  hint?: string;
  /**
   * Shown on the closed header, so folding never hides what is inside.
   *
   * A FUNCTION gets the open state, for the one thing a static string cannot
   * say: whether the panel is open. The chevron already says it, and on most
   * panels that is enough — but a disclosure sitting on top of thirty-seven
   * rows is one somebody scrolls back to, and by then the chevron is a 16px
   * glyph they are looking for rather than a state they can read.
   */
  meta?: ReactNode | ((open: boolean) => ReactNode) | undefined;
  defaultOpen?: boolean;
  /**
   * 2 by default. Set 3 where the panel sits beside sibling sections that are
   * already `h3` — a disclosure is not a more important heading than the list
   * next to it, and an h2 among h3s reads to a screen reader as a new section.
   */
  headingLevel?: 2 | 3;
  /**
   * THE BODY GOES EDGE TO EDGE, UNDER A HAIRLINE.
   *
   * A divided row list cannot live inside the panel's own padding — the rules
   * between rows have to reach both edges or they read as underlines. The
   * header keeps its padding, the body loses it, and the hairline between them
   * is what says the rows are INSIDE this panel rather than beneath it.
   */
  flush?: boolean;
  /**
   * Fired on every toggle. Panels whose content costs a metered request use it
   * to fetch on first open — the body stays mounted while closed, so mounting
   * cannot be the trigger.
   */
  onOpenChange?: ((open: boolean) => void) | undefined;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();

  const Heading = headingLevel === 3 ? "h3" : "h2";

  return (
    <Panel className={cn("print-keep", flush && "overflow-hidden p-0", className)}>
      <button
        type="button"
        // Computed outside the updater deliberately: React invokes a state
        // updater twice in development, so a callback fired inside one runs
        // twice and would send two requests for a single click.
        onClick={() => {
          setOpen(!open);
          onOpenChange?.(!open);
        }}
        aria-expanded={open}
        aria-controls={bodyId}
        className={cn(
          "flex w-full items-start justify-between gap-3 text-left",
          flush && "p-4 sm:p-5",
        )}
      >
        {/*
          A `shrink-0` META STARVES THE TITLE, WHICH IS THE MIN-WIDTH TRAP FROM
          THE OTHER SIDE.

          Measured at 430px on a profile: "15 inactive · 7 pending · 1 status
          undetermined" refused to shrink, so the title block was left about
          90px and its hint set ONE WORD PER LINE — "Normalized / register /
          status / across / every / canonical / asset." A column of single
          words reads as a rendering fault, on the panel whose heading is the
          thing somebody is scanning for.

          The title takes the room first and keeps half of it; the meta may
          shrink and wrap, right-aligned, because a two-line summary beside a
          heading is ordinary and a broken heading is not. Only the chevron is
          immovable — it is a glyph, and squeezing it is what makes a
          disclosure stop looking like one.
        */}
        <div className="min-w-0 flex-1 basis-1/2">
          <Heading className="text-sm font-semibold tracking-tight text-foreground">
            {title}
          </Heading>
          {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <span className="print-hidden flex min-w-0 items-start gap-2 text-right text-xs text-muted-foreground">
          {typeof meta === "function" ? meta(open) : meta}
          <ChevronDown
            aria-hidden
            className={cn(
              "spring-snappy size-4 shrink-0 transition-transform",
              open && "rotate-180",
            )}
          />
        </span>
      </button>
      {/*
        Folding as motion rather than a `hidden` toggle.
        `grid-template-rows: 0fr -> 1fr` is the one way to animate to a height
        nothing has measured — the row resolves to the content's own height, so
        a panel with two bars and one with forty both open at their real size.
        A `max-height` guess would either clip the tall one or make the short
        one appear to hang.

        `min-h-0` on the inner element is load-bearing: a grid item defaults to
        `min-height: auto` and refuses to shrink below its content, which pins
        the row open at full height and defeats the whole mechanism.

        `inert` while closed keeps a keyboard out of content that cannot be
        seen — the fold is visual, and without it Tab walks into a hidden panel.
        Print still forces the row open, so a report carries every section.
      */}
      <div
        id={bodyId}
        {...(open ? {} : { inert: true })}
        className={cn(
          "spring grid transition-[grid-template-rows]",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          "print:grid-rows-[1fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className={flush ? "border-t border-border" : "pt-3"}>{children}</div>
        </div>
      </div>
    </Panel>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 py-2">
      <dt className="label-eyebrow">{label}</dt>
      <dd className="mt-1 break-words text-sm text-foreground">{children ?? "—"}</dd>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border-strong bg-surface/60 px-6 py-12 text-center">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <span aria-hidden>←</span> {label}
    </Link>
  );
}

/** Shared loading treatment: a labelled skeleton, never a bare spinner. */
/**
 * A request is open. One bar, one sentence, and NO percentage.
 *
 * INDETERMINATE IS NOT A LIMITATION HERE, IT IS THE ONLY HONEST SHAPE. Every
 * request this covers is a single server round-trip that reports no milestones:
 * entity resolution, a serial lookup, an address ranking. There is no
 * intermediate figure to show, and a bar creeping upward on a timer would be a
 * number nobody measured — which is the one thing this product does not do.
 * `ResearchProgress` had to learn that the hard way; see its docblock.
 *
 * Omitting `aria-valuenow` is what marks a progressbar indeterminate to
 * assistive technology, so the announcement matches the picture.
 *
 * The band's reduced-motion resting state is in `styles.css`: the global rule
 * collapses an animation to one 0.001ms pass rather than removing it, which
 * would park a travelling band off the end of a track that then looks empty.
 */
export function ProgressBand({ label, className }: { label: string; className?: string }) {
  return (
    <div
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-primary/15", className)}
      role="progressbar"
      aria-label={label}
    >
      <span aria-hidden className="indeterminate-band absolute inset-y-0 left-0 w-1/3">
        <span className="block h-full w-full rounded-full bg-gradient-to-r from-primary/0 via-primary to-primary/0" />
      </span>
    </div>
  );
}

/**
 * The band with the sentence that says what is being waited on.
 *
 * For the places that have no heading of their own — a bare "Resolving
 * “Instagram”…" on the search page, where the line was the entire feedback that
 * anything was happening at all. `ResearchProgress` uses `ProgressBand` alone,
 * because its panel already carries a heading and an elapsed clock.
 */
export function PendingBar({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} role="status" aria-live="polite">
      <p className="text-sm text-muted-foreground">{label}</p>
      <ProgressBand label={label} />
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }, (_, i) => (
          <div
            key={i}
            className="h-[86px] animate-pulse rounded-lg border border-border bg-surface"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-56 animate-pulse rounded-lg border border-border bg-surface" />
        <div className="h-56 animate-pulse rounded-lg border border-border bg-surface" />
      </div>
    </div>
  );
}
