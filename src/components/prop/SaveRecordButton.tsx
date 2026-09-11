/**
 * One tap to keep a record.
 *
 * WHY THIS EXISTS. `/saved` held profiles, jobs and searches — everything
 * except the thing a reader is actually looking at when they decide something
 * is worth coming back to. A mark reached from a landscape has no profile to
 * pin: it is canonicalized under the synthetic entity `tm-landscape`, the dead
 * end `/mark/$serial` was built to route around, so the record sheet offered a
 * bell and a share glyph and no way to keep the record at all.
 *
 * IT SITS BESIDE THEM AND IS DRAWN THE SAME WAY: a 16px glyph in a 36px tap
 * target, wash on hover and press only. § Design's rule that a raised bezel
 * means "this is THE action on this surface" — a submit, a PIN key — and
 * keeping a record is not that any more than watching or sharing is.
 *
 * THE FILL IS THE SAME EARNED EXCEPTION THE BELL MAKES, FOR THE SAME REASON.
 * A filled bookmark says the record is KEPT, which is a STATE rather than a
 * decoration, and a reader coming back has to be able to tell at a glance
 * whether they already did this. It takes the ACCENT as ink rather than a
 * status colour, because green, yellow, black and grey already mean registered,
 * pending, dead and undetermined on the same screen.
 *
 * AND IT IS A BOOKMARK, NOT A STAR. A star reads as a rating, which on a
 * product that refuses to score anything is the one association to avoid.
 *
 * WHAT IT KEEPS IS A POINTER. A kind, a number, and the two words that let the
 * row be read — never a status, because a status is the fact that MOVES and a
 * stale one printed confidently is the answer this product must not give. See
 * `SavedRecord`.
 */
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { SavedRecord } from "@/domain/types";
import { useSavedRecords } from "@/hooks/use-saved-records";

export function SaveRecordButton({
  kind,
  number,
  label,
  owner,
  className,
}: {
  kind: SavedRecord["kind"];
  number: string;
  /** The mark's words or the invention's title, so the row can be read. */
  label?: string | undefined;
  /** The register's own spelling of the recorded owner, where the surface has one. */
  owner?: string | undefined;
  className?: string;
}) {
  const { save, unsave, isSaved, loading } = useSavedRecords();
  const saved = isSaved(kind, number);

  async function toggle() {
    try {
      if (saved) {
        await unsave(kind, number);
        toast("Removed from saved records.");
        return;
      }
      await save({ kind, number, label, owner, savedAt: new Date().toISOString() });
      toast.success("Saved. It is on your Saved page.");
    } catch {
      /*
        THE LOCAL WRITE IS THE ONE THAT DECIDES, so this is nearly unreachable:
        `saveRecord` swallows a quota error and the account sync never throws by
        construction (`rows.ts`). It is here because a refusal nobody is told
        about is a button that looks broken, and § What a reader is never told
        governs the wording: what happened, not which store it happened in.
      */
      toast.error("Could not save that just now — try again in a moment.");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={loading}
      aria-pressed={saved}
      aria-label={saved ? "Remove this record from saved" : "Save this record"}
      title={saved ? "Remove this record from saved" : "Save this record"}
      className={cn(
        "focus-ring spring-snappy flex size-9 shrink-0 items-center justify-center rounded-full transition-[color,background-color,transform] hover:bg-secondary active:scale-95 active:bg-secondary disabled:opacity-60",
        saved ? "text-primary" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {saved ? (
        <BookmarkCheck className="size-4" aria-hidden />
      ) : (
        <Bookmark className="size-4" aria-hidden />
      )}
    </button>
  );
}
