/**
 * One tap to share what is on screen.
 *
 * "ONE TAP" MEANS THE OS SHEET, NOT A DIALOG PROP DRAWS. `navigator.share`
 * opens the native share sheet — Messages, Mail, AirDrop, whatever the phone
 * has — and that is genuinely one tap from the record. A custom share dialog on
 * top of it would be a second tap to reach the first, so there is not one.
 *
 * THE LINK IS MINTED ON TAP, NOT IN ADVANCE. A code created for every record
 * somebody merely looked at is a table full of links nobody sent. The write is
 * one row and no metered call, so doing it on demand costs a moment rather than
 * a budget.
 *
 * FOUR OUTCOMES, AND NONE OF THEM IS A DEAD END. Shortening can fail, the
 * clipboard can be refused, and the share sheet can be dismissed — so the last
 * resort is the link itself, selectable, in a toast. A share control that can
 * leave somebody with nothing is worse than no share control.
 */
import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { createShareLink, shortUrl } from "@/services/share/links";

/** Shown when the clipboard refuses: the link, selectable, rather than lost. */
function SelectableLink({ url }: { url: string }) {
  return (
    <span className="num mt-1 block select-all break-all font-mono text-[11px] text-foreground">
      {url}
    </span>
  );
}

export function ShareButton({
  path,
  label,
  className,
}: {
  /** Where the link goes, relative to the site root. */
  path: string;
  /** What it is, for the accessible name and the OS share sheet's title. */
  label: string;
  className?: string;
}) {
  const [working, setWorking] = useState(false);

  async function share() {
    if (working || typeof window === "undefined") return;
    setWorking(true);

    let url = `${window.location.origin}${path}`;
    let shortened = false;
    try {
      const code = await createShareLink({ data: path });
      if (code) {
        url = shortUrl(window.location.origin, code);
        shortened = true;
      }
    } catch {
      /* The full URL still works. A share that cannot be shortened still shares. */
    }

    /*
      THE NATIVE SHEET FIRST, where there is one. A cancelled share throws
      `AbortError`, which is somebody changing their mind rather than a failure
      — so it is swallowed and nothing is said. Falling through to the clipboard
      after a deliberate cancel would put a link they chose not to send on it.
    */
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: label, url });
        setWorking(false);
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          setWorking(false);
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      toast.success(shortened ? "Link copied" : "Link copied — full length", {
        description: shortened
          ? url
          : `${url} — shortening was unavailable, so this is the full address.`,
      });
    } catch {
      // No clipboard permission. The link is shown instead of lost.
      toast("Copy this link", { description: <SelectableLink url={url} /> });
    }
    setWorking(false);
  }

  return (
    <button
      type="button"
      onClick={() => void share()}
      disabled={working}
      aria-label={label}
      title={label}
      className={cn(
        "focus-ring spring-snappy flex size-11 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-gradient-to-b from-control to-control-edge text-foreground shadow-control transition-[box-shadow,transform] active:scale-[0.97] active:shadow-none disabled:opacity-60",
        className,
      )}
    >
      <Share2 className={cn("size-[19px]", working && "animate-pulse")} aria-hidden />
    </button>
  );
}
