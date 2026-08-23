/**
 * The names a pasted ARTICLE address offers, ranked, for the reader to pick.
 *
 * WHY THIS SCREEN EXISTS AND WHY IT DOES NOT JUST RUN. Pasting a TechCrunch link
 * made prop announce it was searching the register for "techcrunch" — the
 * PUBLISHER, and the one company on that page nobody was asking about.
 * `article-intent.ts` fixes the reading; this is where the reading becomes a
 * choice.
 *
 * The ranking leads and the alternates stay visible. That ordering is the whole
 * arrangement: a model is good at telling a brand from a category word and bad
 * at being audited, so it PROPOSES and the address's own words remain on screen
 * for a reader who disagrees. It is the standing rule for this box — every
 * reinterpretation is shown before it runs and stays correctable — applied to
 * the one input where prop cannot settle the answer with a regex.
 *
 * The publisher is offered too, last. An article on a publication's own site
 * really might be about that publication, and prop is not required to decide.
 */
import { Loader2 } from "lucide-react";
import type { ArticleSubjectOutcome } from "@/services/live/article-subject";
import { cn } from "@/lib/utils";
import { Panel, SectionHeading } from "./primitives";

export function ArticlePick({
  reading,
  publisher,
  outcome,
  isPending,
  onPick,
}: {
  /** How prop read the address, printed verbatim. */
  reading: string;
  publisher: string;
  outcome: ArticleSubjectOutcome | undefined;
  isPending: boolean;
  onPick: (term: string) => void;
}) {
  const ranking = outcome?.ranking;
  const names = ranking ? [ranking.subject, ...ranking.alternates] : [];

  return (
    <section className="mt-8">
      <SectionHeading
        title="Which name should prop research?"
        hint="Taken from the address itself — prop does not open the page."
      />
      <Panel>
        <p className="text-sm text-muted-foreground">{reading}</p>

        {isPending ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Reading the address…
          </p>
        ) : names.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Nothing in that address reads as a name. Search the brand or company directly.
          </p>
        ) : (
          <>
            {/*
              The first chip carries the ranking and the rest carry the address.
              Deliberately the same shape — a leading answer in a different
              component would read as a decision rather than as a suggestion.
            */}
            <ul className="mt-3 flex flex-wrap gap-2">
              {names.map((name, index) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => onPick(name)}
                    className={cn(
                      "spring-snappy rounded-full border px-3 py-1.5 text-sm transition-[border-color,background-color,transform] active:scale-[0.98]",
                      index === 0
                        ? "border-primary/40 bg-accent font-medium text-accent-foreground hover:border-primary/60"
                        : "border-border bg-card text-foreground hover:border-border-strong",
                    )}
                  >
                    {name}
                    {name === publisher ? (
                      <span className="ml-1.5 text-xs text-muted-foreground">publisher</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>

            {/*
              The reason is printed, not implied. A ranking a reader cannot
              argue with is the thing this codebase keeps having to remove.
            */}
            {ranking?.note ? (
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{ranking.note}</p>
            ) : null}

            {/*
              DEGRADED SAYS SO. Without this the deterministic fallback order
              looks exactly like a model's ranking, which is a confidence prop
              did not earn — the same failure as a logo search reporting "no
              design codes" when the vision chain was simply down.
            */}
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {outcome?.degraded
                ? "Ordered by prop alone — repeated words first. No model was available to rank them, so this order is a guess about the address, not about the article."
                : ranking?.model
                  ? `Ordered by ${ranking.model}, from the words in the address only. The article itself was not retrieved.`
                  : "Ordered from the words in the address only."}
            </p>
          </>
        )}
      </Panel>
    </section>
  );
}
