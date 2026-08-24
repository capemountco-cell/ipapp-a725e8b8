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
 * FIVE OUTCOMES, AND NONE OF THEM IS A DEAD END. The sheet with the picture ·
 * the sheet with the link · the picture saved to the device · the clipboard ·
 * the link shown selectable when the clipboard is refused. Shortening can fail,
 * the card can fail to draw and the sheet can be dismissed, and none of those
 * may take the share down with it. A share control that can leave somebody with
 * nothing is worse than no share control.
 */
import { useState } from "react";
import { Share } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { createShareLink, shortUrl } from "@/services/share/links";
import { buildShareCard } from "@/services/share/card";
import { shareCardBlob } from "@/services/share/card-canvas";
import { sharePayload } from "@/services/share/payload";
import type { LandscapeResult } from "@/services/mark-landscape";

/** `spots-on-the-us-register.png` — a filename that says what the picture is. */
const slug = (term: string) =>
  term
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "search";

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
  landscape,
}: {
  /** Where the link goes, relative to the site root. */
  path: string;
  /** What it is, for the accessible name and the OS share sheet's title. */
  label: string;
  className?: string;
  /**
   * Given, the share carries a PICTURE of this verdict rather than only a link.
   *
   * "Is Spots taken?" is answered by two lines, and a URL puts a tap between
   * the question and the answer — in a group thread most people never take it,
   * so the finding arrives as a grey rectangle nobody opens. The link still
   * travels with the image for anyone who wants the records behind it.
   */
  landscape?: LandscapeResult | undefined;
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
      THE PICTURE FIRST, WHERE THE SHEET WILL TAKE ONE.

      `canShare({ files })` is the test, and `sharePayload` is what makes it an
      honest one — the object asked about is the object shared. Asking about a
      file and then sharing a file BESIDE A URL is what put a link-only sheet on
      an iPhone with a perfectly good card already drawn.

      The card is drawn only when this is a landscape and only on the tap, like
      the short code — nobody who merely looked at a result should have paid for
      a PNG.
    */
    let file: File | undefined;
    if (landscape) {
      try {
        const blob = await shareCardBlob(buildShareCard(landscape, url, new Date()));
        if (blob)
          file = new File([blob], `${slug(landscape.term)}-on-the-us-register.png`, {
            type: "image/png",
          });
      } catch (error) {
        // A card that will not draw is not a failed share: the link still goes.
        console.error("share card failed", error);
      }
    }

    /*
      A cancelled share throws `AbortError`, which is somebody changing their
      mind rather than a failure — so it is swallowed and nothing is said.
      Falling through to the clipboard after a deliberate cancel would put a
      link they chose not to send onto it.
    */
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      const payload = sharePayload({
        label,
        url,
        file,
        canShareFiles:
          !!file &&
          typeof navigator.canShare === "function" &&
          navigator.canShare({ files: [file] }),
      });
      try {
        await navigator.share(payload);
        setWorking(false);
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          setWorking(false);
          return;
        }
      }
    }

    /*
      NO SHEET, BUT A PICTURE: hand over the file itself. On a desktop this is
      the rung that keeps the feature — the image is the thing being shared, so
      saving it beats silently falling back to a link that was not the ask.
    */
    if (file) {
      try {
        const href = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = href;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(href);
        toast.success("Image saved", { description: `${url} — the link travels with it.` });
        setWorking(false);
        return;
      } catch {
        // Fall through to the link, which has never needed permission.
      }
    }

    /*
      A PICTURE THAT WAS ASKED FOR AND NEVER DREW IS SAID OUT LOUD.

      Falling through to the link silently is the failure this codebase keeps
      meeting from new directions: somebody taps share on a verdict, gets a URL,
      and has no way to tell whether prop chose that or whether the card broke.
      The share still happens — the link has never needed anything to work — and
      the sentence says which of the two it was.
    */
    const cardExpected = !!landscape && !file;

    try {
      await navigator.clipboard.writeText(url);
      toast.success(cardExpected ? "Link copied — no image" : "Link copied", {
        description: cardExpected
          ? `${url} — the picture could not be drawn here, so the link went instead.`
          : shortened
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
      /*
        A QUIET GLYPH, NOT A RAISED CONTROL.

        It was `border-border-strong` over the top-lit `control` gradient with
        `shadow-control` — which is § Design's BEZEL, and the bezel means "this
        is the action on this surface". A submit button and a PIN key are that;
        a share affordance is not. On the landscape panel it put a 44px filled
        control against an 11px grey eyebrow, so the heaviest object on the card
        was the one thing nobody came to the page to press.

        The weight is now the icon alone. The 36px box is a TAP TARGET rather
        than a shape a reader is meant to see — the wash appears on hover and
        press, so it still answers a finger without sitting there at rest.
      */
      className={cn(
        "focus-ring spring-snappy flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] hover:bg-secondary hover:text-foreground active:scale-95 active:bg-secondary disabled:opacity-60",
        className,
      )}
    >
      {/*
        `Share` and not `Share2`. The three-node graph is the abstract
        share-to-a-network mark; this is the box-and-arrow every iPhone puts on
        the control that opens the sheet this button opens, and it is the
        lighter of the two at 16px.
      */}
      <Share className={cn("size-4", working && "animate-pulse")} aria-hidden />
    </button>
  );
}
