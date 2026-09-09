/**
 * One tap to be told when a record changes.
 *
 * WHY THIS EXISTS. Every answer prop gives is a snapshot. A mark that is live
 * today is cancelled in eight months; an application pending today registers
 * next spring; an owner changes when a company is bought. A reader who cared
 * about one record had no way to hear about any of that short of searching for
 * it again — and prop already normalizes exactly the fields that move, so it
 * can tell.
 *
 * IT SITS BESIDE SHARE AND IS DRAWN THE SAME WAY: a 16px glyph in a 36px tap
 * target, wash on hover and press only. § Design's rule that a raised bezel
 * means "this is THE action on this surface" — a submit, a PIN key — and
 * watching is not that any more than sharing is.
 *
 * THE HUE IS THE ONE EXCEPTION AND IT IS EARNED. A filled bell says the watch
 * is ON, which is a STATE rather than a decoration, and a reader coming back to
 * a record has to be able to tell at a glance whether they already asked. It
 * takes the ACCENT as ink rather than a status colour, because green, yellow,
 * black and grey already mean registered, pending, dead and undetermined on the
 * same screen and a fifth hue that means something else would break the rule
 * this palette holds hardest.
 *
 * FIVE REFUSALS, EACH WITH ITS OWN SENTENCE. Notifications can fail because the
 * browser has no push at all, because this is an iPhone and Apple requires the
 * site on the Home Screen first, because permission was denied, because a
 * request did not complete, or because there is no watch store here to write
 * to. Collapsing those into one message is the failure this codebase keeps
 * meeting: a refusal nobody can act on — and the last two were collapsed, which
 * is how the bell spent months telling everybody to try again in a moment about
 * a store that a rolled-back migration had never created.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  addWatch,
  getPushKey,
  listWatches,
  removeWatch,
  type WatchKind,
} from "@/services/watch/watch";
import {
  currentEndpoint,
  needsHomeScreen,
  pushSupported,
  subscribeToPush,
} from "@/services/watch/subscribe";

export function WatchButton({
  kind,
  number,
  label,
  fingerprint,
  className,
}: {
  kind: WatchKind;
  number: string;
  /** The mark's words or the invention's title, so a notification can name it. */
  label?: string | undefined;
  /**
   * The record's state RIGHT NOW.
   *
   * Stored as the baseline the moment a watch is created, so a change that
   * happened before anybody was watching is not announced as news the first
   * time the sweep looks. Absent when the record has not loaded yet, and the
   * sweep then establishes the baseline on its first successful read instead.
   */
  fingerprint?: string | undefined;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const [endpoint, setEndpoint] = useState<string | undefined>(undefined);

  // What this browser is already subscribed with, if anything. Nothing is
  // registered or requested here — reading a subscription needs no permission.
  useEffect(() => {
    let live = true;
    void currentEndpoint().then((value) => {
      if (live) setEndpoint(value);
    });
    return () => {
      live = false;
    };
  }, []);

  const { data: watches } = useQuery({
    queryKey: ["watches", endpoint],
    queryFn: () => listWatches({ data: endpoint! }),
    enabled: !!endpoint,
    staleTime: 30_000,
  });

  const watching = !!watches?.some((w) => w.kind === kind && w.number === number.toUpperCase());

  const toggle = useMutation({
    mutationFn: async (): Promise<"on" | "off"> => {
      if (endpoint && watching) {
        await removeWatch({ data: { endpoint, kind, number } });
        return "off";
      }

      /*
        THE KEY IS FETCHED BEFORE THE PERMISSION PROMPT, because the prompt has
        to happen inside the tap: a browser refuses one that is not tied to a
        gesture, and the activation window closes if the handler waits too long
        after. Fetching first means `requestPermission` is the next thing that
        happens rather than the thing after a round trip.
      */
      let live = endpoint;
      if (!live) {
        const key = await getPushKey();
        if (!("key" in key)) throw new Error(key.problem);
        const outcome = await subscribeToPush(key.key);
        if (outcome.state !== "ready") throw new Error(outcome.state);
        live = outcome.endpoint;
        setEndpoint(live);
      }

      const wrote = await addWatch({ data: { endpoint: live, kind, number, label, fingerprint } });
      if (wrote !== "ok") throw new Error(wrote);
      return "on";
    },
    onSuccess: (state) => {
      void queryClient.invalidateQueries({ queryKey: ["watches"] });
      toast.success(
        state === "on"
          ? "Watching. Bird will tell you when the register moves this record."
          : "No longer watching this record.",
      );
    },
    onError: (error: Error) => {
      /*
        NAMED BY WHAT HAPPENED. "Could not enable notifications" is the sentence
        that would have covered all four of these, and it is the one a reader
        can do nothing with — three of the four have a next step.

        AND `no-store` IS THE FIFTH, ADDED BECAUSE THE FALLBACK WAS OFFERING A
        RETRY THAT COULD NEVER WORK. Bird answered and has nowhere to keep a
        watch, so tapping again in a moment does nothing at all; saying so is
        the honest half, and WHY is the operator's to see rather than a
        reader's — § What a reader is never told keeps the plumbing off this
        screen, and the panel at `/aaravos` is where it becomes actionable.
      */
      const message =
        error.message === "needs-install"
          ? "On iPhone, add Bird to your Home Screen first — notifications only work from there."
          : error.message === "denied"
            ? "Notifications are blocked for this site. Turn them back on in your browser settings."
            : error.message === "unsupported"
              ? "This browser cannot show notifications."
              : error.message === "no-store"
                ? "Bird cannot watch records here yet."
                : "Could not set that up just now — try again in a moment.";
      toast.error(message);
    },
  });

  /*
    HIDDEN WHERE IT CANNOT WORK, EXCEPT ON AN IPHONE. A browser with no push at
    all should not show a control that can only refuse — but an iPhone CAN do
    this one step from here, and hiding it there would be prop deciding somebody
    is not interested rather than telling them how.
  */
  if (typeof window !== "undefined" && !pushSupported() && !needsHomeScreen()) return null;

  const Icon = watching ? BellRing : Bell;

  return (
    <button
      type="button"
      onClick={() => toggle.mutate()}
      disabled={toggle.isPending}
      aria-pressed={watching}
      aria-label={watching ? "Stop watching this record" : "Watch this record for changes"}
      title={watching ? "Stop watching this record" : "Watch this record for changes"}
      className={cn(
        "focus-ring spring-snappy flex size-9 shrink-0 items-center justify-center rounded-full transition-[color,background-color,transform] hover:bg-secondary active:scale-95 active:bg-secondary disabled:opacity-60",
        watching ? "text-primary" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Icon className={cn("size-4", toggle.isPending && "animate-pulse")} aria-hidden />
    </button>
  );
}
