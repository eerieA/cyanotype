// SPIKE — throwaway. Measures the manifest's arithmetic against the browser's
// real layout, so the error is a number rather than an impression.
//
// Checks CONTAINER anchors (the row-anchor model), not leaf rects. Reports each
// anchor's certainty flag alongside its error, because the claim under test is
// not "always exact" but "exact whenever it says it is".

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { manifest } = require("./measure");
const { render } = require("../../src/renderer");
const { parse } = require("../../src/parser");

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const FIXTURE = process.argv[2] || "02menu.ui";
const src = fs.readFileSync(path.join(__dirname, FIXTURE), "utf8");
const m = manifest(src);

// Tag every container in the DOM with the same positional name measure.js uses,
// so the two can be compared without relying on labels.
const probeScript = `
<script>
  const out = {};
  const body = document.querySelector('.screen-body');
  function walk(el, name) {
    const cls = el.className || '';
    const isBox = cls.includes('box');
    const isStack = cls.includes('stack');
    if (name && (isBox || isStack)) {
      const r = el.getBoundingClientRect();
      out[name] = {x:r.x, y:r.y, w:r.width, h:r.height};
    }
    // Only descend into columns/boxes, matching measure.js.
    const isRow = isStack && getComputedStyle(el).flexDirection === 'row';
    if (isRow) return;
    let i = 0;
    for (const c of el.children) {
      const kid = c.getAttribute('data-label') ||
        ((isBox ? 'box.' : 'col.') + i);
      walk(c, name === null ? ('root.' + i) : kid);
      i++;
    }
  }
  let i = 0;
  for (const c of body.children) { walk(c, 'root.' + i); i++; }
  document.title = 'RECTS' + JSON.stringify(out);
</script>`;

const html = render(parse(src))
  .replace("<body>", `<body style="margin:0;padding:0"><style>.screen{margin:0 !important}</style>`)
  .replace("</body>", probeScript + "</body>");

const probe = path.join(__dirname, `_probe_${FIXTURE}.html`);
fs.writeFileSync(probe, html);

const r = spawnSync(
  EDGE,
  [
    "--headless=new", "--disable-gpu", "--no-sandbox",
    "--virtual-time-budget=2000", "--dump-dom",
    "file:///" + probe.replace(/\\/g, "/"),
  ],
  { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 }
);

const match = /RECTS(\{.*?\})<\/title>/s.exec(r.stdout);
if (!match) {
  console.error("could not read rects from DOM dump");
  process.exit(1);
}
const actual = JSON.parse(match[1]);

console.log(`${FIXTURE}\n`);
console.log("anchor          certain   computed(x,y,w,h)        actual(x,y,w,h)         dx   dy   dw   dh");

let worstCertain = 0;
let worstAny = 0;
for (const [key, a] of Object.entries(actual)) {
  const c = m.anchors[key];
  if (!c) continue;
  const dx = c.x - a.x, dy = c.y - a.y, dw = c.w - a.w, dh = c.h - a.h;
  worstAny = Math.max(worstAny, Math.abs(dy));
  if (c.certain) worstCertain = Math.max(worstCertain, Math.abs(dy));
  const f = (n) => String(Math.round(n)).padStart(3);
  const q = (o) => `${f(o.x)},${f(o.y)},${f(o.w)},${f(o.h)}`.padEnd(23);
  console.log(
    `${key.padEnd(15)} ${(c.certain ? "yes" : "NO ").padEnd(9)} ${q(c)} ${q(a)} ${f(dx)}  ${f(dy)}  ${f(dw)}  ${f(dh)}`
  );
}

console.log(`\nworst dy among CERTAIN anchors: ${Math.round(worstCertain)}px`);
console.log(`worst dy among all anchors:     ${Math.round(worstAny)}px`);
fs.unlinkSync(probe);
