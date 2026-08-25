/**
 * The picture USPTO printed with the patent.
 *
 * WHY IT LEADS. A trademark record IS a name and reads as one; a patent record
 * is a title, a number, three dates and a wall of classifications, and none of
 * those tells a reader in a second what the invention looks like. The drawing
 * does, which is why the front page of every published US patent carries one.
 * So it sits FIRST on the record surfaces, above the recorded detail, and it
 * appears on a row as a thumbnail — where it is the only thing in the list that
 * distinguishes one four-line block of grey text from the next.
 *
 * NOT EVERY PATENT HAS ONE, AND THAT IS SILENT. An unpublished application has
 * no document at all; a chemical or software patent may have no sheet sparse
 * enough to read as line art. § Live sources rule 6 is about refusing to print
 * a gap where a NUMBER goes — a drawing is not a figure, and a line saying "no
 * drawing could be retrieved" repeated down a hundred rows is noise about
 * prop's plumbing rather than a fact about the register. The panel and the
 * thumbnail both render nothing.
 *
 * THE LAYOUT SLOT IS DECIDED BEFORE THE ANSWER ARRIVES, and it has to be:
 * reserving it once the picture lands would reflow a list under the reader's
 * thumb. `PatentDrawingThumb` therefore takes its space from whether a
 * PUBLICATION NUMBER exists — a fact the search already returned — rather than
 * from whether a drawing was found, and holds it either way.
 */
import { useEffect, useRef, useState } from "react";
import { ProgressBand } from "./primitives";
import { usePatentDrawing } from "@/hooks/use-ip-data";

/**
 * How large a drawing is asked for, per surface.
 *
 * ONE DOCUMENT, READ ONCE PER SIZE. The edge is part of the query key, so a row
 * and the sheet opened from it are two entries rather than one shared picture
 * at the wrong scale — worth it, because the whole document is pulled either
 * way and a thumbnail upscaled to fill a panel is unreadable line art.
 */
const EDGE = { thumb: 112, panel: 720 } as const;

/**
 * On screen yet.
 *
 * A HUNDRED ROWS EACH PULL A MEGABYTE, WHICH IS THE WHOLE REASON THIS EXISTS.
 * The document endpoint offers no way to fetch one page, so a drawing costs the
 * entire publication — fine once, on demand, and not a hundred times because a
 * list rendered. The observer bounds it to what a reader is actually looking
 * at, and `once` keeps it fetched when the row scrolls back off.
 *
 * `rootMargin` starts the request a screen early, because the picture takes a
 * moment: a thumbnail that only begins loading as the row crosses the fold
 * arrives after the reader has passed it.
 */
function useOnScreen<T extends HTMLElement>(ref: React.RefObject<T | null>): boolean {
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const node = ref.current;
    // No observer means no way to bound the cost, so nothing is requested —
    // rather than falling back to fetching every row at once.
    if (!node || seen || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [ref, seen]);

  return seen;
}

/**
 * The drawing on a record surface — the sheet and `/patent/$applicationNumber`.
 *
 * WHITE, NOT `card`, AND THAT IS ABOUT THE ARTWORK. A patent drawing is black
 * ink on white paper with no background of its own, so any tinted surface
 * behind it shows through the sheet as a wash the examiner never saw. It is the
 * one place in prop that pins a background rather than taking the surface it
 * sits on.
 */
export function PatentDrawingPanel({
  publicationNumber,
  enabled = true,
}: {
  publicationNumber: string | undefined;
  enabled?: boolean;
}) {
  const query = usePatentDrawing(publicationNumber, EDGE.panel, enabled);

  if (!publicationNumber?.trim()) return null;

  if (query.isPending) {
    /*
      A MEASURED WAIT, NOT A GUESSED ONE. The whole document is being pulled and
      the endpoint reports no progress, so this is indeterminate like every
      other open request in prop — and it is reserved space rather than a
      spinner, because the picture that lands here is tall and popping it in
      under the reader's thumb moves the record they were reading.
    */
    return (
      <div className="flex h-40 flex-col justify-center rounded-xl border border-border bg-white px-4">
        <ProgressBand label="Retrieving the published drawing…" />
      </div>
    );
  }

  const drawing = query.data;
  // Silent. See the header: an absent drawing is a fact about this patent, and
  // a sentence about a request is not something a reader can act on.
  if (!drawing) return null;

  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-white">
      {/*
        CAPPED, BECAUSE A DRAWING SHEET IS TALLER THAN A PHONE. Rendered at its
        own proportions the publication measured earlier came to 693px on a
        390px screen — the record's own facts pushed entirely below the fold,
        which is exactly what `LongText` had to fix for a goods-and-services
        recitation. `object-contain` letterboxes rather than cropping: a figure
        prop cannot fit whole is one it should still show whole. 60svh leaves
        the caption and the first field peeking under it, so the page reads as
        having more below.
      */}
      <img
        src={drawing.dataUrl}
        width={drawing.width}
        height={drawing.height}
        alt="The first drawing sheet of the published patent document"
        className="mx-auto block h-auto max-h-[60svh] w-full max-w-full object-contain"
      />
      {/*
        THE SHEET IS NAMED, because the picture is a CROP of one page of a
        document that usually has several. Saying which one keeps it a citation
        rather than an illustration — the same reason every number on a profile
        traces to the record behind it.
      */}
      <figcaption className="border-t border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        Sheet from the published document, cropped to the drawing. Further sheets are on the
        register.
      </figcaption>
    </figure>
  );
}

/**
 * The drawing beside a row in a list.
 *
 * IT IS DECORATION-FREE ON PURPOSE: no border, no frame, no placeholder glyph.
 * A row that has no drawing must look like a row, not like a row with a broken
 * picture in it.
 *
 * AND IT TAKES NO SPACE IT CANNOT FILL. The first version held the slot open
 * whatever the answer, so the whole list would keep one left edge. Measured on
 * a real portfolio that is the worse trade by a long way: an applicant's
 * filings come back newest first and a recently filed application has not
 * published, so Apple's list opened on a full phone screen of rows indented
 * behind 56px of nothing. A ragged edge looks like a layout that slipped; a
 * column of white looks like a feature that broke.
 *
 * THE ONE THING IT STILL HOLDS SPACE FOR IS AN OPEN QUESTION. While the
 * document is being retrieved the answer is genuinely unknown, and collapsing
 * the row only to push it open again when the picture lands is a reflow under
 * the reader's thumb. So: nothing before there is anything to ask about,
 * space while it is being asked, and nothing again once the answer is no.
 */
export function PatentDrawingThumb({
  publicationNumber,
}: {
  publicationNumber: string | undefined;
}) {
  const box = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(box);
  const published = !!publicationNumber?.trim();
  const query = usePatentDrawing(publicationNumber, EDGE.thumb, onScreen);

  // No publication, no document, no question to hold space for. An application
  // that has not published is the ordinary case in a recent portfolio, not an
  // exception worth a gap.
  if (!published) return null;

  const drawing = query.data;
  /*
    `isFetched` rather than `!isPending`: a query that has not been enabled yet
    is neither pending nor fetched, and that is exactly the state a row below
    the fold is in — the observer has not reached it. Collapsing there would
    mean the list reflowed as the reader scrolled into it.
  */
  if (query.isFetched && !drawing) return null;

  return (
    <div
      ref={box}
      aria-hidden={!drawing}
      className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden sm:h-16 sm:w-16"
    >
      {drawing ? (
        <img
          src={drawing.dataUrl}
          width={drawing.width}
          height={drawing.height}
          alt=""
          loading="lazy"
          className="max-h-full max-w-full object-contain"
        />
      ) : null}
    </div>
  );
}
