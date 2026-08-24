import { encode } from "/home/user/ipapp/node_modules/uqr/dist/index.mjs";
import { writeFileSync } from "fs";

const FONT = `ui-sans-serif, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;
const INK = {
  fg: "#1c1a17",
  muted: "#7c7871",
  border: "#e5e2dc",
  track: "#f2f0ec",
  card: "#ffffff",
};
const URL_ = "https://ip.kazaa.cc/s/3989sz";
const ADDRESS = "ip.kazaa.cc/s/3989sz";
const qr = encode(URL_, { border: 1, ecc: "M" });

function qrSvg(module) {
  const size = module * qr.size;
  let rects = "";
  for (let r = 0; r < qr.size; r++)
    for (let c = 0; c < qr.size; c++)
      if (qr.data[r][c]) rects += `<rect x="${c}" y="${r}" width="1" height="1" />`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${qr.size} ${qr.size}" shape-rendering="crispEdges" fill="${INK.fg}" aria-hidden="true">${rects}</svg>`;
}

const SEGMENTS = [
  { label: "Registered", count: 3, fill: "#35ea52" },
  { label: "Pending", count: 2, fill: "#f0cc00" },
  { label: "Dead", count: 7, fill: "#1c1a17" },
];
const TOTAL = 12;
const CAVEAT = [
  "12 US marks reading &ldquo;Fitstar&rdquo;, 5 of them live (registered or still in prosecution). The",
  "index also returned 38 marks whose text does not contain &ldquo;Fitstar&rdquo; &mdash; its search is",
  "fuzzy &mdash; and prop does not count them.",
];

function card({ module, band }) {
  const height = 741 - 140 + band;
  const bar = SEGMENTS.map(
    (s) =>
      `<div style="width: ${((s.count / TOTAL) * 100).toFixed(4)}%; background: ${s.fill};"></div>`,
  ).join("\n          ");
  const legend = SEGMENTS.map(
    (s) => `<div style="display: flex; align-items: center; gap: 12px;">
            <span style="width: 14px; height: 14px; border-radius: 999px; background: ${s.fill};"></span>
            <span style="color: ${INK.muted};">${s.label}</span>
            <span style="color: ${INK.fg}; font-weight: 600;">${s.count}</span>
          </div>`,
  ).join("\n          ");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
  <style>
    body { margin: 0; font-family: ${FONT}; background: #f7f6f3; }
    a { color: ${INK.fg}; } a:hover { color: #000000; }
  </style>
</helmet>
<div style="width: 1200px; height: ${height}px; box-sizing: border-box; padding: 72px; background: ${INK.card}; display: flex; flex-direction: column; font-family: ${FONT}; -webkit-font-smoothing: antialiased;">

  <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 32px;">
    <span style="font-size: 30px; font-weight: 500; letter-spacing: 2.4px; text-transform: uppercase; color: ${INK.muted};">Marks reading &ldquo;Fitstar&rdquo;</span>
    <span style="font-size: 26px; font-weight: 400; color: ${INK.muted}; white-space: nowrap;">US register &middot; 24 Aug 2026</span>
  </div>

  <p style="margin: 30px 0 0 0; font-size: 56px; line-height: 65px; font-weight: 600; color: ${INK.fg};">12 US marks have this name. 5 are live.</p>

  <div style="margin-top: 44px; display: flex; height: 22px; border-radius: 11px; overflow: hidden; background: ${INK.track};">
          ${bar}
  </div>

  <div style="margin-top: 38px; display: flex; align-items: center; gap: 40px; font-size: 30px; font-weight: 400;">
          ${legend}
  </div>

  <p style="margin: 40px 0 0 0; font-size: 28px; line-height: 44px; font-weight: 400; color: ${INK.muted};">${CAVEAT.join("<br />")}</p>

  <div style="margin-top: auto; height: ${band}px; border-top: 1px solid ${INK.border}; display: flex; align-items: center; justify-content: space-between; gap: 32px;">
    <span style="font-size: 38px; font-weight: 700; color: ${INK.fg};">prop</span>
    <div style="display: flex; align-items: center; gap: 22px;">
      <span style="font-size: 28px; font-weight: 400; color: ${INK.muted}; white-space: nowrap;">${ADDRESS}</span>
      ${qrSvg(module)}
    </div>
  </div>

</div>
</x-dc>
</body>
</html>
`;
}

const boards = [
  ["Compact.dc.html", { module: 2, band: 78 }],
  ["Current.dc.html", { module: 4, band: 140 }],
];
for (const [name, opts] of boards) writeFileSync(name, card(opts));

const h = (band) => 741 - 140 + band;
writeFileSync(
  "canvas.json",
  JSON.stringify(
    {
      artboards: [
        {
          file: "Compact.dc.html",
          title: "Smaller still — 62px code",
          x: 0,
          y: 0,
          w: 1200,
          h: h(78),
        },
        {
          file: "Current.dc.html",
          title: "Previous — 124px code",
          x: 1320,
          y: 0,
          w: 1200,
          h: h(140),
        },
      ],
      annotations: [
        {
          id: "axis",
          x: 0,
          y: -260,
          w: 900,
          text: "SHIPPED: 93px, a 3px module.\n\nThe code is drawn on whole pixels per module — 31 modules for this address — so the only sizes available are 62 (2px), 93 (3px) and 124 (4px). These two are what 93 was weighed against; the card itself is in the app now, so it is not repeated here.\n\nThe finding that mattered: 124 existed because a 4.39px module on a FRACTIONAL grid failed to decode, and that was read as needing a bigger code. It needed a crisp one. At 3px, measured three times, it decodes at full size, at 600px and at the 400px a thread thumbnail shows — everything 4px did.",
        },
        {
          id: "compact",
          x: 0,
          y: 760,
          w: 380,
          text: "SMALLER STILL · 2px module\n\nMatched to the type: 1.6x the wordmark's height, the lightest the corner can look.\n\nRejected because it does not scan. At 2px a module survives neither a forward nor a photograph, so the code becomes decoration — and the footer's rule is that it is the address or it does not belong on the card.",
        },
        {
          id: "current",
          x: 1320,
          y: 760,
          w: 380,
          text: "PREVIOUS · 4px module\n\nSized for a case that turned out to be a rendering fault rather than a scale one.\n\n3.3x the wordmark's height and the heaviest object on a card whose subject is a sentence. It buys nothing a decoder can measure over 93.",
        },
      ],
      launch: { view: "canvas" },
    },
    null,
    2,
  ),
);
console.log("modules", qr.size, "sizes", boards.map(([, o]) => o.module * qr.size).join(" / "));
