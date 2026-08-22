/**
 * A model's reading of the portfolio, on the profile page.
 *
 * IT SHOWS NO SCORE, and that is the point of it. It was a 0–100 figure with
 * bands, and a number with no denominator sitting at the foot of a column of
 * traceable metrics borrowed their credibility without earning it. Words can be
 * checked against the records above them; "64 / 100" could not be checked
 * against anything.
 *
 * ASKED FOR, NEVER PRESENT BY DEFAULT. It is the one thing on this page a
 * reader cannot recompute for themselves, so they ask rather than find it
 * already sitting among figures they can. It also spends a metered call.
 */
import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { readPortfolio } from "@/services/live/source-status";
import {
  buildDigest,
  READING_DISCLAIMER,
  type PortfolioReading,
} from "@/services/live/portfolio-reading";
import type { IpProfile } from "@/domain/types";

type State =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; value: PortfolioReading }
  | { kind: "failed"; why: string };

export function PortfolioReadingPanel({ profile }: { profile: IpProfile }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  const run = async () => {
    setState({ kind: "running" });
    try {
      const outcome = await readPortfolio({ data: buildDigest(profile) });
      setState(
        outcome.reading
          ? { kind: "done", value: outcome.reading }
          : {
              kind: "failed",
              // Names the vendor and its status, the same as the logo search.
              // "It did not work" sends a reader nowhere.
              why:
                outcome.attempts.length > 0
                  ? `No reading: ${outcome.attempts.join(", ")}.`
                  : "No model is configured on this deployment, so no reading could be made.",
            },
      );
    } catch {
      setState({ kind: "failed", why: "The reading could not be reached." });
    }
  };

  return (
    <section className="rounded-xl bg-card p-5">
      <h2 className="text-sm font-medium">What the records show</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        A model reads the records on this page and describes them. It does not score them.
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
          {state.kind === "running" ? "Reading…" : "Read this portfolio"}
        </Button>
      ) : null}

      {state.kind === "failed" ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{state.why}</p>
      ) : null}

      {state.kind === "done" ? (
        <div className="mt-4">
          <p className="text-sm leading-relaxed">{state.value.headline}</p>

          {/*
            Each observation with the figures under it. The evidence is printed
            rather than implied, because this is the one panel on the page whose
            claims a reader has to check against the records themselves.
          */}
          <ul className="mt-3 space-y-2.5">
            {state.value.observations.map((observation) => (
              <li key={observation.text} className="min-w-0">
                <p className="text-xs leading-relaxed">{observation.text}</p>
                <p className="num mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {observation.evidence}
                </p>
              </li>
            ))}
          </ul>

          {/* What the records do not contain. Observations, never advice. */}
          {state.value.gaps.length > 0 ? (
            <div className="mt-4 border-t border-border pt-3">
              <p className="label-eyebrow">Not in the records</p>
              <ul className="mt-1.5 space-y-1">
                {state.value.gaps.map((gap) => (
                  <li key={gap} className="text-xs leading-relaxed text-muted-foreground">
                    {gap}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* What the reading could not see. Never omitted. */}
          <ul className="mt-3 space-y-1 border-t border-border pt-3">
            {state.value.limits.map((limit) => (
              <li key={limit} className="text-xs leading-relaxed text-muted-foreground">
                {limit}
              </li>
            ))}
          </ul>

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {READING_DISCLAIMER}
            {state.value.model ? ` Written by ${state.value.model}.` : ""}
          </p>

          <Button type="button" variant="ghost" className="mt-2 px-0" onClick={() => void run()}>
            Read again
          </Button>
        </div>
      ) : null}
    </section>
  );
}
