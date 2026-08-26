/**
 * The register identifiers an article cites, confirmed, above the names.
 *
 * IT LEADS THE ARTICLE PANEL BECAUSE IT IS THE ANSWER. The names come from the
 * ADDRESS and are a question — "which of these is the piece about?" — while a
 * cited patent number is a fact prop has already put to the register and had
 * confirmed. Pasting a story about a patent suit, the useful thing on the page
 * was "US Patent No. RE47,533" and prop offered `banking`, `law` and `accused`.
 *
 * EVERY ROW OPENS A RECORD. That is the whole point of confirming them: a
 * number prop could not resolve is one it does not print, so anything here is
 * a working destination rather than a suggestion.
 */
import { Link } from "@tanstack/react-router";
import { Panel } from "./primitives";
import type { ArticleIdentifiers } from "@/services/live/source-status";

export function ArticleCitations({
  result,
  isPending,
}: {
  result: ArticleIdentifiers | null | undefined;
  isPending: boolean;
}) {
  /*
    SILENT WHILE IT LOOKS, AND SILENT WHEN THERE IS NOTHING. Most articles cite
    no register identifier at all, so a panel announcing that on every paste
    would be noise about prop's plumbing on a screen that already has an answer
    below it — § What a reader is never told. The names are the fallback and
    they are already there.
  */
  if (isPending || !result) return null;

  /*
    NOTHING CONFIRMED, BUT SOMETHING CITED AND UNREACHABLE. That is a gap, not
    an empty page — § Live sources rule 6 — so it is said rather than swallowed.
    Silence here would have the screen claim the article cites no register
    number when prop simply could not ask.
  */
  if (result.cited.length === 0) {
    return result.unchecked > 0 ? (
      <Panel className="mb-4">
        <p className="label-eyebrow">Cited in this article</p>
        <p className="mt-1.5 text-sm text-foreground">
          {result.unchecked === 1
            ? "One register number is cited in this page, and could not be checked just now."
            : `${result.unchecked} register numbers are cited in this page, and could not be checked just now.`}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          prop shows a cited number only once a register has confirmed it. Trying again may be
          enough.
        </p>
      </Panel>
    ) : null;
  }

  return (
    <Panel className="mb-4">
      <p className="label-eyebrow">Cited in this article</p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        {/*
          NAMED AS WHAT IT IS: prop read the page for register numbers and put
          each one to the register. It did not read the story, and the sentence
          says so rather than letting a reader assume it did.
        */}
        Register numbers found in the page and confirmed against the register. prop reads the page
        for identifiers only — never for parties, claims or conclusions.
      </p>

      <ul className="mt-3 divide-y divide-border border-t border-border">
        {result.cited.map((cited) => (
          <li key={`${cited.kind}:${cited.number}`} className="py-2.5">
            {cited.kind === "patent" ? (
              <Link
                to="/patent/$applicationNumber"
                params={{ applicationNumber: cited.number }}
                className="text-sm font-medium text-foreground underline-offset-2 hover:underline"
              >
                US patent <span className="num">{cited.printed}</span>
              </Link>
            ) : (
              <Link
                to="/mark/$serial"
                params={{ serial: cited.number }}
                className="text-sm font-medium text-foreground underline-offset-2 hover:underline"
              >
                US trademark serial <span className="num">{cited.printed}</span>
              </Link>
            )}
          </li>
        ))}
      </ul>

      {/*
        WHAT WAS DROPPED IS COUNTED. A registration number prop cannot look up,
        or a number the register did not confirm, is left out — and a silent
        drop reads as "the article cited nothing", which is the habit § Live
        sources rule 6 exists to break.
      */}
      {result.unconfirmed > 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {result.unconfirmed === 1
            ? "One other number was"
            : `${result.unconfirmed} other numbers were`}{" "}
          cited and not shown — prop could not confirm {result.unconfirmed === 1 ? "it" : "them"}{" "}
          against a register, and a registration number has no lookup at all.
        </p>
      ) : null}
    </Panel>
  );
}
