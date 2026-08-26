/**
 * Guards the rule that a READER is never told about prop's plumbing.
 *
 * WHY THIS IS A RULE AND NOT A PREFERENCE. A record sheet said "This deployment
 * has no key for the US patent register". Every word was true, and none of it
 * was the reader's business: they cannot set a key, the sentence tells them
 * something about prop's billing rather than about their search, and a product
 * that discusses its own credentials in front of a customer reads as unfinished.
 * The honest thing a reader needs is that the register was NOT reached and that
 * trying again may work.
 *
 * IT DOES NOT RELAX § LIVE SOURCES RULE 6. A source that was not searched is
 * still reported as not-checked and never as a zero — that rule is about
 * refusing to present an unchecked register as an empty result, and it says
 * nothing about naming the reason. "Could not be reached just now" keeps the
 * whole of it; "no API key is set" was never what made it honest.
 *
 * WHAT IS EXEMPT, AND WHY. The operator's OWN surfaces: `/aaravos` exists to
 * tell one person exactly which secret is missing, and `check-deployment.ts` is
 * a terminal diagnostic for the same person. Server logs keep the detail too —
 * see § vendor anonymity, which draws the same line for vendor names. The rule
 * is about what a VISITOR is shown, not about what prop knows.
 *
 * WHAT IT CHECKS. Rendered text — string literals, template literals and JSX
 * text. Comments are left alone: an explanation of why a branch exists is for
 * whoever reads the file, and this file is itself full of them.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.tsx?$/.test(entry) ? [full] : [];
  });
}

/**
 * The vocabulary of prop's own plumbing.
 *
 * Deliberately narrow. "Not checked" and "could not be reached" are the honest
 * sentences this rule exists to preserve, so they are not here; what is here is
 * every way of saying "somebody has not paid for or configured something",
 * which is the part a visitor can neither act on nor should be shown.
 */
const PLUMBING_PROSE = /\b(api[- ]?key|credential|this deployment|env(?:ironment)? variable)/i;

/**
 * THE CONCEPT, NOT A LIST OF PHRASINGS — AND THE LIST IS WHY THIS EXISTS.
 *
 * The footer told every visitor "US patents are not [searched], because no
 * USPTO patent key is configured", on every interior screen, and this guard
 * passed it. Three near-misses at once, each one a word away from a rule that
 * was already here:
 *
 *   * `not configured` did not match "…key **is** configured", because the
 *     negation was carried thirty characters earlier by "no";
 *   * `no key\b` did not match "**no** USPTO patent **key**", because two words
 *     sat in between;
 *   * `USPTO_ODP\w*` did not match "USPTO patent key", which names the same
 *     secret without the underscores.
 *
 * A lexicon of exact phrasings always misses one — the lesson § An article
 * address already draws about its noise list — and here a miss ships to every
 * screen. So these match the SHAPE of the claim instead: a key that is or is
 * not set up, and a state of configuration in either polarity. Prose about a
 * source being unreachable does not use either.
 */
const PLUMBING_KEY =
  /\bno\b[^.;!?\u2014]{0,40}\bkeys?\b|\bkeys?\b[^.;!?\u2014]{0,30}\b(?:configur\w+|is set|isn't set|missing|absent|required)/i;

/**
 * CONFIGURATION IN ANY POLARITY, because the negation may be anywhere.
 *
 * "is configured", "not configured", "not fully configured", "misconfigured" —
 * a visitor cannot act on any of them. The second of those was already banned
 * and `account.ts` still said "Accounts are not FULLY configured" to somebody
 * trying to sign up, one adverb away from the rule.
 *
 * `ConfiguredState`, `isAccountsConfigured` and the `"not-configured"` outcome
 * are IDENTIFIERS rather than copy, and `renderedText` only ever hands this
 * literals and JSX text — but a quoted union member reads as a literal, so the
 * hyphenated and camel spellings are excluded by shape rather than by name.
 */
const PLUMBING_CONFIG = /(?<![-\w])(?:un|mis)?configur(?:ed|ation|e|ing)\b(?!-)/i;

/**
 * Settings names, matched CASE-SENSITIVELY on purpose.
 *
 * An environment variable is SHOUTED and a Postgres table is not, which is the
 * whole difference between `PROP_SUPABASE_URL` — a thing only an operator can
 * set — and `prop_saved_profiles`, a table name that is code identity no reader
 * ever meets. Matching either case would fail this file on every query the
 * account layer makes.
 */
const PLUMBING_SETTING = /\b(USPTO_ODP\w*|[A-Z][A-Z0-9]*_API_KEY|SUPABASE_[A-Z_]+|PROP_[A-Z_]+)\b/;

/**
 * The operator's own screens, where naming the missing secret IS the feature.
 *
 * `/aaravos` is unlinked and behind two factors; `OperatorLock` is its door.
 * Anything added here is a deliberate decision that the surface belongs to the
 * one person who can act on what it says.
 */
const OPERATOR_SURFACES = [
  "src/routes/aaravos.tsx",
  "src/components/prop/OperatorPanel.tsx",
  "src/components/prop/OperatorLock.tsx",
];

const readerFacing = walk(path.join(root, "src"))
  .map((file) => path.relative(root, file))
  .filter(
    (file) =>
      !file.endsWith(".server.ts") &&
      !/\.test\.tsx?$/.test(file) &&
      !file.includes("__fixtures__") &&
      !file.includes("/admin/") &&
      !OPERATOR_SURFACES.includes(file),
  );

/** Every string literal, template literal and JSX text node, minus imports. */
function renderedText(source: string): string {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const withoutImports = withoutComments
    .replace(/^\s*import[\s\S]*?from\s*["'][^"']*["'];?$/gm, "")
    .replace(/\bimport\(\s*["'][^"']*["']\s*\)/g, "import()");

  /*
    A STRING BEING COMPARED AGAINST IS NOT COPY. `readableError` matches an
    upstream service's own wording — `message.includes("invalid login
    credentials")` — in order to REPLACE it with prop's sentence. Reading that
    as displayed text would fail the file that exists to keep the phrase off the
    screen, which is the opposite of the rule.
  */
  /*
    AN INTERPOLATION IS CODE, NOT PROSE. `USPTO status ${key}` reads a variable
    called `key` into a sentence, and left in place it looks exactly like a
    sentence about a credential. Substituting a placeholder keeps the shape of
    the copy and drops the identifier.
  */
  const withoutInterpolation = withoutImports.replace(/\$\{[^{}]*\}/g, "\u2026");

  const withoutComparisons = withoutInterpolation.replace(
    /\.(?:includes|startsWith|endsWith|indexOf)\(\s*(?:"[^"\n]*"|'[^'\n]*'|`[^`]*`)/g,
    ".compare(",
  );

  /*
    A BARE STATE TOKEN IS NOT COPY. `"unconfigured"` is a union member that
    `logo-quota` and `useLogoBatch` switch on; it is code identity a reader
    never meets, and the same string as prose ("accounts are unconfigured")
    would be a sentence. One lowercase word with no spaces is the shape of the
    former and never of the latter.
  */
  const literals = (withoutComparisons.match(/"[^"\n]*"|'[^'\n]*'|`[^`]*`/g) ?? []).filter(
    (literal) => !/^["'`][a-z][a-z0-9-]*["'`]$/.test(literal),
  );

  /*
    AND JSX TEXT MAY NOT SPAN A STATEMENT. `useState<AccountRecord |
    undefined>(undefined);` puts a `>` and a `<` on either side of real code, so
    the naive match swallowed a variable declaration and read it as prose —
    which failed a file whose copy was clean. Text between two tags carries no
    semicolon and no assignment.
  */
  const jsxText = (withoutComparisons.match(/>[^<>{}]+</g) ?? []).filter(
    (text) => !/[;=]/.test(text),
  );

  return [...literals, ...jsxText].join("\n");
}

describe("a reader is never shown prop's plumbing", () => {
  it.each(readerFacing)("%s renders no configuration detail", (relative) => {
    const text = renderedText(readFileSync(path.join(root, relative), "utf8"));
    expect(
      text,
      "say the source could not be reached and to try again — never why, in prop's own terms",
    ).not.toMatch(PLUMBING_PROSE);
    expect(text, "a settings name is for the one person who can set it").not.toMatch(
      PLUMBING_SETTING,
    );
    expect(text, "a secret a reader cannot set is never the reason they are given").not.toMatch(
      PLUMBING_KEY,
    );
    expect(
      text,
      "whether something is configured is the operator's business, in either polarity",
    ).not.toMatch(PLUMBING_CONFIG);
  });

  /*
   * THE HONEST HALF HAS TO SURVIVE. Dropping the reason must not turn a
   * not-checked source into a silent zero, which is the failure § Live sources
   * rule 6 exists to prevent and the reason that copy was written in the first
   * place.
   */
  it("still says a patent count of zero is not-checked rather than none", () => {
    const source = readFileSync(path.join(root, "src/services/live/source-status.ts"), "utf8");
    expect(source).toMatch(/not checked, not none/);
  });

  it("still offers the reader the one thing they can do", () => {
    for (const file of [
      "src/components/prop/PatentRecordSheet.tsx",
      "src/routes/patent.$applicationNumber.tsx",
      "src/services/live/logo-vision.ts",
    ]) {
      expect(readFileSync(path.join(root, file), "utf8")).toMatch(/try again/i);
    }
  });
});
