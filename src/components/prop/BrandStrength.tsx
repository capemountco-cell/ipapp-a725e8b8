/**
 * The model-scored portfolio assessment, on the profile page.
 *
 * ASKED FOR, NEVER PRESENT BY DEFAULT, and the placement is the argument. Every
 * other figure on this page is a count a reader can recompute from the records
 * below it. This one is a judgement — so it does not sit silently among them
 * looking like the same kind of number. A reader asks, and the panel then shows
 * its reasoning, its blind spots and which model formed the view.
 *
 * It also spends a metered call, so running it on every profile view would bill
 * for a figure most readers never asked to see.
 */
import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { assessBrandStrength } from "@/services/live/source-status";
import {
  buildDigest,
  STRENGTH_DISCLAIMER,
  type BrandStrength as Assessment,
  type StrengthBand,
} from "@/services/live/brand-strength";
import type { IpProfile } from "@/domain/types";
import { cn } from "@/lib/utils";

const BAND_LABEL: Record<StrengthBand, string> = {
  limited: "Limited",
  developing: "Developing",
  established: "Established",
  extensive: "Extensive",
};

const EFFECT_MARK: Record<"raises" | "lowers" | "neutral", string> = {
  raises: "+",
  lowers: "−",
  neutral: "·",
};

export function BrandStrengthPanel({ profile }: { profile: IpProfile }) {
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "running" }
    | { kind: "done"; value: Assessment }
    | { kind: "failed"; why: string }
  >({ kind: "idle" });

  const run = async () => {
    setState({ kind: "running" });
    try {
      const outcome = await assessBrandStrength({ data: buildDigest(profile) });
      setState(
        outcome.assessment
          ? { kind: "done", value: outcome.assessment }
          : {
              kind: "failed",
              // Names the vendor and its status, the same as the logo search.
              // "It did not work" sends a reader nowhere.
              why:
                outcome.attempts.length > 0
                  ? `No assessment: ${outcome.attempts.join(", ")}.`
                  : "No model is configured on this deployment, so no assessment could be made.",
            },
      );
    } catch {
      setState({ kind: "failed", why: "The assessment could not be reached." });
    }
  };

  return (
    <section className="rounded-xl bg-card p-5">
      <h2 className="text-sm font-medium">Portfolio assessment</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        A model reads the records on this page and scores what they support.
      </p>

      {state.kind === "idle" || state.kind === "running" ? (
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          disabled={state.kind === "running"}
          onClick={() => void run()}
        >
          {state.kind === "running" ? (
            <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />
          ) : null}
          {state.kind === "running" ? "Assessing…" : "Assess this portfolio"}
        </Button>
      ) : null}

      {state.kind === "failed" ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{state.why}</p>
      ) : null}

      {state.kind === "done" ? (
        <div className="mt-4">
          <div className="flex items-baseline gap-3">
            <span className="num text-3xl font-medium tabular-nums">{state.value.score}</span>
            <span className="text-xs text-muted-foreground">/ 100</span>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs">
              {BAND_LABEL[state.value.band]}
            </span>
          </div>

          {state.value.summary ? (
            <p className="mt-2 text-sm leading-relaxed">{state.value.summary}</p>
          ) : null}

          {/*
            The reasoning, always. A score with no visible factors is a vibe
            with a number attached, and this is the one figure on the page a
            reader cannot recompute for themselves.
          */}
          {state.value.factors.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {state.value.factors.map((factor) => (
                <li key={factor.label} className="flex gap-2 text-xs leading-relaxed">
                  <span
                    aria-hidden
                    className={cn(
                      "num mt-px w-3 shrink-0 text-center",
                      factor.effect === "raises" && "text-foreground",
                      factor.effect === "lowers" && "text-muted-foreground",
                      factor.effect === "neutral" && "text-muted-foreground/60",
                    )}
                  >
                    {EFFECT_MARK[factor.effect]}
                  </span>
                  <span className="min-w-0">
                    <span className="font-medium">{factor.label}</span>{" "}
                    <span className="text-muted-foreground">{factor.finding}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          {/* What it could not see. Never omitted — see `brand-strength.ts`. */}
          <ul className="mt-3 space-y-1 border-t border-border pt-3">
            {state.value.limits.map((limit) => (
              <li key={limit} className="text-xs leading-relaxed text-muted-foreground">
                {limit}
              </li>
            ))}
          </ul>

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {STRENGTH_DISCLAIMER}
            {state.value.model ? ` Scored by ${state.value.model}.` : ""}
          </p>

          <Button type="button" variant="ghost" className="mt-2 px-0" onClick={() => void run()}>
            Assess again
          </Button>
        </div>
      ) : null}
    </section>
  );
}
