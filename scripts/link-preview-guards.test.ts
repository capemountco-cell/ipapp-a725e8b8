/**
 * Guards what a LINK SCRAPER sees, which is not what a browser sees.
 *
 * A message preview — iMessage, Slack, WhatsApp, Twitter — is composed by a
 * bot that fetches the URL once and reads the HTML. It does not run the page's
 * JavaScript. So anything a page fills in after it loads reaches nobody who is
 * deciding whether to tap.
 *
 * Both defences below were absent, and the symptom was the same for every
 * short link prop had ever minted: the card showed the ROOT site's title and
 * description whatever the link actually pointed at. Measured on the deployed
 * app, `/s/fyqmqp` answered 200 carrying the landing page's own `og:title`.
 *
 * String assertions, so they prove the defences are in place rather than that
 * the server behaves — the HTTP status and the rendered tags were checked with
 * curl against a real build.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("a short link", () => {
  it("resolves in a loader and redirects, rather than navigating in the browser", () => {
    const source = read("src/routes/s.$code.tsx");

    expect(source, "resolution has to happen where a scraper can see it").toContain("loader:");
    expect(source, "and answer with a real redirect, which every scraper follows").toContain(
      "throw redirect(",
    );
    /*
      The browser-side navigate is what this replaced. Left in place it would
      still work for a person and still leave the card wrong, which is the
      failure that hides: nothing looks broken to whoever sent the link.
    */
    expect(source, "the client-side navigate must be gone, not merely bypassed").not.toContain(
      "useNavigate",
    );
  });

  it("still refuses to redirect a code that resolves to nothing", () => {
    // Silently landing somebody on `/` after they opened a link is prop
    // pretending the link worked.
    const source = read("src/routes/s.$code.tsx");
    expect(source).toContain("That link did not resolve");
    expect(source).toContain("if (path) throw redirect(");
  });
});

describe("a shared record", () => {
  it("loads on the server so its card can name the mark", () => {
    const source = read("src/routes/mark.$serial.tsx");

    expect(source, "the record must be fetched before the head is written").toContain("loader:");
    expect(source, "and the head must actually read it").toContain("loaderData");
    expect(source, "og:title is what a card shows — a bare title is not enough").toContain(
      "og:title",
    );
  });

  it("names the mark where there is one and the serial where there is not", () => {
    const source = read("src/routes/mark.$serial.tsx");
    const head = source.slice(
      source.indexOf("head: ({ params, loaderData })"),
      source.indexOf("component: MarkPage"),
    );

    expect(head, "the mark's own words lead").toContain("asset?.title");
    expect(head, "and the serial stands in rather than a name prop never read").toContain(
      "params.serial",
    );
  });

  it("does not fetch the record twice", () => {
    // The loader already has it; hydrating and asking again is one wasted round
    // trip on the one page built to be opened from a message.
    const source = read("src/routes/mark.$serial.tsx");
    expect(source).toContain("Route.useLoaderData()");
    expect(source).toMatch(/useMarkRecord\(serial, true, loaded\)/);
  });
});

describe("a shared patent", () => {
  /*
   * THE SAME THREE GUARANTEES AS THE MARK PAGE, on the route built to close the
   * gap it left. A patent had no address of its own — `/asset/{id}` resolves a
   * record out of its owner's profile and has no loader — so every shared
   * patent link previewed as "Record detail — prop".
   */
  it("loads on the server so its card can name the invention", () => {
    const source = read("src/routes/patent.$applicationNumber.tsx");

    expect(source, "the record must be fetched before the head is written").toContain("loader:");
    expect(source, "and the head must actually read it").toContain("loaderData");
    expect(source, "og:title is what a card shows — a bare title is not enough").toContain(
      "og:title",
    );
  });

  it("names the invention where there is one and the number where there is not", () => {
    const source = read("src/routes/patent.$applicationNumber.tsx");
    const head = source.slice(
      source.indexOf("head: ({ params, loaderData })"),
      source.indexOf("component: PatentPage"),
    );

    expect(head, "the invention's own title leads").toContain("asset?.title");
    expect(head, "and the number stands in rather than a name prop never read").toContain(
      "params.applicationNumber",
    );
  });

  it("does not fetch the record twice", () => {
    const source = read("src/routes/patent.$applicationNumber.tsx");
    expect(source).toContain("Route.useLoaderData()");
    expect(source).toMatch(/usePatentRecord\(applicationNumber, true, loaded\)/);
  });

  /*
   * A PATENT TITLE IS A SENTENCE, NOT A NAME. § Design puts the display serif
   * on a mark because a mark IS a name; a specification title set that way runs
   * to five lines of decoration before a single fact.
   */
  it("sets the title as prose rather than in the display serif", () => {
    const source = read("src/routes/patent.$applicationNumber.tsx");
    const h1 = source.slice(source.indexOf("<h1"), source.indexOf("</h1>"));
    expect(h1).not.toContain("display");
  });
});

describe("a shared search", () => {
  it("is titled by its term rather than by the product", () => {
    const source = read("src/routes/index.tsx");
    const head = source.slice(
      source.indexOf("head: ({ match })"),
      source.indexOf("component: Home"),
    );

    expect(head, "the term comes from the URL, so it costs no request").toContain("match.search.q");
    expect(head, "and a bare landing page keeps the product's own card").toContain(
      "prop — research and quantify intellectual property",
    );
  });
});
