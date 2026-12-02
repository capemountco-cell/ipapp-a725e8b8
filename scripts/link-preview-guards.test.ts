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
import { cardUrl } from "../src/services/og/origin";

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
  /*
   * TWO ADDRESSES, ONE PAGE. `/mark/{serial}` is what every link inside Bird
   * uses and `/mark/{serial}/{slug}` is the canonical one a search engine is
   * told about; both routes hand the same loader, head and component the
   * serial, so every guarantee below is asserted of both.
   */
  const MARK_ROUTES = ["src/routes/mark.$serial.tsx", "src/routes/mark.$serial_.$slug.tsx"];
  const PAGE = "src/components/prop/MarkRecordPage.tsx";

  it.each(MARK_ROUTES)("%s loads on the server so its card can name the mark", (route) => {
    const source = read(route);
    expect(source, "the record must be fetched before the head is written").toContain(
      "loader: markLoader",
    );
    expect(source, "and the head must actually read it").toContain("head: markHead");
    expect(read(PAGE), "og:title is what a card shows — a bare title is not enough").toContain(
      "og:title",
    );
  });

  it("names the mark where there is one and the serial where there is not", () => {
    const source = read(PAGE);
    const head = source.slice(
      source.indexOf("export function markHead("),
      source.indexOf("export function markHeaders("),
    );

    expect(head, "the mark's own words lead").toContain("asset?.title");
    expect(head, "and the serial stands in rather than a name prop never read").toContain(
      "params.serial",
    );
  });

  it.each(MARK_ROUTES)("%s does not fetch the record twice", (route) => {
    // The loader already has it; hydrating and asking again is one wasted round
    // trip on the one page built to be opened from a message.
    expect(read(route)).toContain("Route.useLoaderData()");
    expect(read(PAGE)).toMatch(/useMarkRecord\(serial, true, loaded\.record\)/);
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
    expect(source).toMatch(/usePatentRecord\(applicationNumber, true, loaded\.record\)/);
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
      "Bird — research and quantify intellectual property",
    );
  });
});

/*
 * THE CARD'S PICTURE.
 *
 * Every link prop had ever minted previewed with NO IMAGE AT ALL, measured on
 * the deployment: `og:image` was emitted as the ROOT-RELATIVE `/og.png`,
 * because `VITE_SITE_URL` is substituted at BUILD time and this deployment
 * supplies configuration as RUNTIME secrets, so it resolved to an empty string
 * on a project that looked correctly configured. iMessage, WhatsApp and Slack
 * all refuse a relative `og:image`. The file's own comment had guessed that
 * "most — but not all — crawlers resolve" one; the guess was wrong for every
 * client this product is actually shared in.
 */
describe("a card's picture", () => {
  it("is absolute, or it is not claimed at all", () => {
    expect(cardUrl("https://example.test", "/og/mark/99897981.png")).toBe(
      "https://example.test/og/mark/99897981.png",
    );
    // Never a relative URL: that is the bug, and returning one would restore it
    // quietly instead of falling back to the root's own card.
    expect(cardUrl("", "/og/mark/99897981.png")).toBeUndefined();
    expect(cardUrl(undefined, "/og/mark/99897981.png")).toBeUndefined();
  });

  it("comes from the request rather than from a build-time setting", () => {
    const source = read("src/routes/__root.tsx");
    // The origin is resolved per request; a build variable cannot carry it.
    expect(source).toContain("resolveOrigin");
    /*
      The CODE, not the prose. This file explains the bug it fixes and names the
      variable while doing so — the same distinction § What a reader is never
      told draws between a string being compared against and a string being
      printed. `site-origin.server.ts` still honours the variable as an override
      where a build genuinely carried one; what must never come back is this
      file deciding an origin from it.
    */
    expect(source).not.toMatch(/import\.meta\.env\.VITE_SITE_URL/);
  });

  /*
   * THE ENDPOINT TAKES TWO SHAPES AND NOTHING ELSE. A loose pattern here would
   * let any path ending `.png` reach a fetch of somebody else's choosing —
   * the open-redirect shape § Sharing a result spends three separate checks
   * preventing. None of these may be answered; they fall through to the router.
   */
  it("answers only the two paths it defines", async () => {
    const { serveOgImage } = await import("../src/lib/og-image.server");
    const hostile = [
      "https://prop.test/og/mark/evil.png",
      "https://prop.test/og/mark/../../secret.png",
      "https://prop.test/og/mark/999999999999.png",
      "https://prop.test/og/mark/1234567.png.jpg",
      "https://prop.test/og/patent/;rm.png",
      "https://prop.test/og/patent/.png",
      "https://prop.test/ogx/mark/12345678.png",
      "https://prop.test/og.png",
    ];
    for (const url of hostile) {
      expect(await serveOgImage(new Request(url)), url).toBeUndefined();
    }
    // And a write is never an image request.
    expect(
      await serveOgImage(new Request("https://prop.test/og/mark/12345678.png", { method: "POST" })),
    ).toBeUndefined();
  });
});
