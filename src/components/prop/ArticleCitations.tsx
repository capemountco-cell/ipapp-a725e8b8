/**
 * The register identifiers an article cites, confirmed, above the names.
 *
 * IT LEADS THE ARTICLE PANEL BECAUSE IT IS THE ANSWER. The names come from the
 * ADDRESS and are a question — "which of these is the piece about?" — while a
 * cited patent number is a fact prop has already put to the register and had
 * confirmed. Pasting a story about a patent suit, the useful thing on the page
 * was "US Patent No. RE47,533" and prop offered `banking`, `law` and `accused`.
 *
 * AND THE NUMBER ALONE WAS STILL NOT THE ANSWER. The first version confirmed
 * `RE47,533` and printed it bare, so the screen proved a number was real and
 * left a reader no closer to whose patent it is — on a page whose whole subject
 * is one company suing another. THE REGISTER NAMES THE HOLDER ON THAT VERY
 * NUMBER, so prop asks it: the article supplied the number and nothing else,
 * and every word beside it was retrieved rather than read out of prose.
 *
 * EVERY ROW OPENS A RECORD, AND EVERY HOLDER OPENS A SEARCH. That is the whole
 * point of confirming them: a number prop could not resolve is one it does not
 * print, so anything here is a working destination rather than a suggestion.
 * The holder hands off to entity resolution rather than asserting which company
 * a string means — the same refusal a landscape row makes.
 */
import { Link } from "@tanstack/react-router";
import { Panel } from "./primitives";
import { citedHolders } from "@/services/article-identifiers";
import { collapseRepeatedName } from "@/services/display";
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
          Bird shows a cited number only once a register has confirmed it. Trying again may be
          enough.
        </p>
      </Panel>
    ) : null;
  }

  const holders = citedHolders(result.cited).map(collapseRepeatedName);

  return (
    <Panel className="mb-4">
      <p className="label-eyebrow">Cited in this article</p>

      {/*
        THE COMPANY LEADS, BECAUSE THE COMPANY IS WHAT THE STORY IS ABOUT. A
        reader pasting a piece about a patent suit wants the party before the
        paperwork, and the register put that name on the cited number itself —
        so this is a retrieved fact rather than a reading of the article. It is
        deliberately phrased as what the register RECORDS: prop is not saying
        who sued whom, and the piece may name parties the register does not.

        One search per holder rather than a resolution: `/?q=` runs prop's own
        register-derived entity resolution and ranks the real candidates, which
        is the hand-off every other surface makes rather than deciding which
        company a string means.
      */}
      {holders.length > 0 ? (
        <>
          <p className="mt-1.5 text-pretty text-sm leading-snug text-foreground">
            The register records{" "}
            {holders.map((name, index) => (
              <span key={name}>
                {index > 0 ? (index === holders.length - 1 ? " and " : ", ") : null}
                <Link
                  to="/"
                  search={{ q: name }}
                  className="link font-medium"
                  title={`Resolve “${name}” against the registers`}
                >
                  {name}
                </Link>
              </span>
            ))}{" "}
            on {result.cited.length === 1 ? "the number" : "the numbers"} this page cites.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Tap a name to open everything that company holds.
          </p>
        </>
      ) : null}

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {/*
          NAMED AS WHAT IT IS: prop read the page for register numbers and put
          each one to the register. It did not read the story, and the sentence
          says so rather than letting a reader assume it did.
        */}
        Register numbers found in the page and confirmed against the register. prop reads the page
        for identifiers only — never for parties, claims or conclusions.
      </p>

      <ul className="mt-3 divide-y divide-border border-t border-border">
        {result.cited.map((cited) => {
          const holder = cited.holder ? collapseRepeatedName(cited.holder) : undefined;
          return (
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

              {/*
                WHAT THE REGISTER HOLDS UNDER THAT NUMBER, under the number
                itself. A title tells a reader in a glance whether the citation
                is the one the story is about; the holder is per-row because a
                page can cite two companies' patents and the sentence above
                cannot say which is which.

                Absent when the register supplied none — never filled in from
                the page, and never guessed.
              */}
              {holder || cited.title ? (
                <p className="mt-0.5 text-pretty text-xs leading-snug text-muted-foreground">
                  {holder}
                  {holder && cited.title ? " · " : null}
                  {cited.title}
                </p>
              ) : null}
            </li>
          );
        })}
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
          cited and not shown — Bird could not confirm {result.unconfirmed === 1 ? "it" : "them"}{" "}
          against a register, and a registration number has no lookup at all.
        </p>
      ) : null}
    </Panel>
  );
}
