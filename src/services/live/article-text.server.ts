/**
 * The text of a page prop was handed, and the register identifiers in it.
 *
 * THIS IS THE ONE PLACE PROP RETRIEVES A PAGE IT WAS GIVEN, and the rule it
 * replaces stood in three files: "the address is READ, NEVER FETCHED".
 * That rule was right about what it was guarding — prop must not lift claims,
 * parties or conclusions out of somebody's prose — and wrong that reading the
 * address was enough. Measured on a real story: the URL named the DEFENDANT and
 * nothing else, while the plaintiff and the patent number lived in the body, so
 * the one fact a reader came for was the one prop refused to look at.
 *
 * WHAT IT TAKES IS IDENTIFIERS, AND ONLY IDENTIFIERS. Not a name, not a
 * sentence, not a summary — see `article-identifiers.ts` for why the narrowing
 * IS the safety. Every value leaving here has been put to a register and
 * answered, so a bad parse yields nothing rather than a wrong company.
 *
 * NOTHING IS STORED. The page is fetched, scanned and dropped inside one
 * request. prop keeps no copy of anybody's article, and the only thing that
 * survives the call is a list of numbers the register confirmed.
 *
 * SERVER-ONLY, and not merely by convention: a browser fetch would be refused
 * by CORS on most publications, and it would put the reader's own IP and
 * headers in front of the publisher, which is not something a search box
 * should do on their behalf.
 */
import {
  isVerifiable,
  readCitedIdentifiers,
  textFromHtml,
  type ArticleIdentifiers,
  type CitedIdentifier,
} from "../article-identifiers";

const LIMITS = {
  /** A news page is a few hundred KB; a cap keeps a hostile one bounded. */
  bytes: 3 * 1024 * 1024,
  timeoutMs: 12_000,
  /** Verification requests. Each is one HEAD or one index lookup. */
  checks: 6,
} as const;

/** Only a real web address, and only the two schemes a page is served over. */
function readable(url: string): URL | undefined {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function fetchText(url: URL, signal?: AbortSignal | undefined): Promise<string | undefined> {
  try {
    const response = await fetch(url, {
      signal: signal ?? AbortSignal.timeout(LIMITS.timeoutMs),
      redirect: "follow",
      headers: { accept: "text/html,application/xhtml+xml" },
    });
    if (!response.ok) return undefined;

    const type = response.headers.get("content-type") ?? "";
    // A PDF or an image is not a page prop can read, and decoding one here
    // would be a second, unrelated capability arriving by accident.
    if (!/text\/html|application\/xhtml/i.test(type)) return undefined;

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > LIMITS.bytes) return undefined;

    return textFromHtml(new TextDecoder("utf-8", { fatal: false }).decode(bytes));
  } catch {
    return undefined;
  }
}

/* ---------- verification ---------- */

const DOCUMENT_URL = "https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf";

/**
 * `unknown` IS A THIRD ANSWER AND IT IS NOT `no`.
 *
 * "The register says this patent does not exist" and "prop could not ask" are
 * different facts, and § Live sources rule 6 is the rule that they must never
 * be printed as one. Here it decides what a reader is told: a DENIED number was
 * a bad parse and deserves silence, while an UNCHECKED one is a real citation
 * prop simply could not confirm — and saying nothing about it would be the
 * screen claiming the article cited nothing.
 */
type Checked = "yes" | "no" | "unknown";

/**
 * Whether USPTO PUBLISHED a document under this number, by a HEAD.
 *
 * The public document endpoint answers `200` for a published patent and `404`
 * for one that does not exist — probed both ways — and a HEAD downloads no
 * body, so confirming six citations is six round trips and no megabytes. It
 * needs no credential, which is why it survives as the fallback below.
 */
async function documentExists(number: string, signal?: AbortSignal | undefined): Promise<Checked> {
  try {
    const response = await fetch(`${DOCUMENT_URL}/${number}`, {
      method: "HEAD",
      signal: signal ?? AbortSignal.timeout(LIMITS.timeoutMs),
    });
    if (response.ok) return "yes";
    // A 404 is the endpoint ANSWERING: no such published document. Anything
    // else is the request not completing on its terms.
    return response.status === 404 ? "no" : "unknown";
  } catch {
    return "unknown";
  }
}

/** What a register said about one cited number: whether it holds it, and whose it is. */
interface Answer {
  checked: Checked;
  holder?: string | undefined;
  title?: string | undefined;
}

/**
 * A CITED PATENT, PUT TO THE REGISTER RATHER THAN MERELY TO THE DOCUMENT STORE.
 *
 * The first version asked only whether a published document existed, which is
 * cheap, needs no credential and answers half the question. The half it left
 * out is the one a reader came for: a story about a patent suit is ABOUT the
 * parties, and the register records the applicant on the very number the story
 * cites. Asking the register is therefore one request that both confirms the
 * citation and names the company — from a register record, never from the
 * article's prose, which is what keeps this inside the bargain
 * `article-identifiers` sets out.
 *
 * THE DOCUMENT ENDPOINT REMAINS THE FALLBACK, and it is not redundancy for its
 * own sake: it needs no credential and the register lookup does, so a
 * deployment whose patent register cannot be reached still confirms the number
 * — with no holder beside it, which is § Live sources rule 6 rather than a
 * degraded guess. `absent` from the register is NOT taken as absent either: it
 * is carried to the document endpoint, because a number that endpoint serves is
 * a published patent whatever the search field made of it.
 */
async function patentAnswer(number: string, signal?: AbortSignal | undefined): Promise<Answer> {
  try {
    const { lookupPatentApplication } = await import("./uspto-patents.server");
    const found = await lookupPatentApplication(number, new Date().toISOString(), signal);
    if (found.outcome === "found") {
      return {
        checked: "yes",
        holder: found.record.nativeOwnerName || undefined,
        title: found.record.title || undefined,
      };
    }
  } catch {
    // Falls through to the document endpoint, which is the point of having it.
  }
  return { checked: await documentExists(number, signal) };
}

async function markAnswer(serial: string, signal?: AbortSignal | undefined): Promise<Answer> {
  try {
    const { lookupSerial } = await import("./markbase.server");
    const found = await lookupSerial(serial, new Date().toISOString(), signal);
    if (found.outcome === "found") {
      return {
        checked: "yes",
        holder: found.record.nativeOwnerName || undefined,
        title: found.record.title || undefined,
      };
    }
    // A mark the index holds but publishes no wording for still EXISTS — see
    // § The record sheet on `unpresentable`. `absent` is the index answering;
    // anything else is a gap.
    if (found.outcome === "unpresentable") return { checked: "yes" };
    return { checked: found.outcome === "absent" ? "no" : "unknown" };
  } catch {
    return { checked: "unknown" };
  }
}

/**
 * Every register identifier a page cites, confirmed.
 *
 * `undefined` means prop could not read the page at all — a paywall, a
 * redirect to a login, a publication that answers a robot with a stub. That is
 * a gap and the screen says so; it is never "this article cites no patents".
 */
export async function readArticleIdentifiers(
  url: string,
  signal?: AbortSignal | undefined,
): Promise<ArticleIdentifiers | undefined> {
  const address = readable(url);
  if (!address) return undefined;

  const text = await fetchText(address, signal);
  if (text === undefined) return undefined;

  const cited = readCitedIdentifiers(text).slice(0, LIMITS.checks);
  const confirmed: CitedIdentifier[] = [];
  let unchecked = 0;

  for (const identifier of cited) {
    // A registration number has no lookup at all, so it is refused rather than
    // unchecked — prop is not waiting on anything.
    if (!isVerifiable(identifier.kind)) continue;

    const answer =
      identifier.kind === "patent"
        ? await patentAnswer(identifier.number, signal)
        : await markAnswer(identifier.number, signal);

    /*
      THE HOLDER TRAVELS WITH THE NUMBER, and only when a register supplied one.
      An absent holder is left absent rather than filled from the page: the
      whole reason this is safe to show is that no word of it came out of the
      article.
    */
    if (answer.checked === "yes") {
      confirmed.push({ ...identifier, holder: answer.holder, title: answer.title });
    } else if (answer.checked === "unknown") unchecked += 1;
  }

  return {
    cited: confirmed,
    unconfirmed: cited.length - confirmed.length - unchecked,
    unchecked,
  };
}
