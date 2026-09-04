// SPIKE — throwaway. See docs/engineering/build-plan.md §3.2.
//
// Layer 2: place two screens on an author-declared grid and route one orthogonal
// edge from a control inside the first to the second.
//
// The ADR-004 test is structural, and it is enforced by what this file imports:
// only `manifest` from measure.js, never the parser, the renderer, or the AST.
// Everything below works on {size, anchors} -- numbers. If this file ever needs
// to look at a node, the opacity claim is false.

const fs = require("fs");
const path = require("path");
const { manifest } = require("./measure");
const { render } = require("../../src/renderer");
const { parse } = require("../../src/parser");

const GRID_GAP = 140;   // horizontal space between stage columns
const MARGIN = 40;

// --- Routing -----------------------------------------------------------------
// Orthogonal 3-segment route: out of the source's right edge, across the gutter,
// into the target's left edge. No obstacle avoidance -- build-plan.md §3.2 puts
// that out of scope.

function route(from, to) {
  const midX = (from.x + from.w + to.x) / 2;
  return [
    { x: from.x + from.w, y: from.y },
    { x: midX, y: from.y },
    { x: midX, y: to.y },
    { x: to.x, y: to.y },
  ];
}

function polyline(points) {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

// --- Flow layout -------------------------------------------------------------

function buildFlow(steps, edge) {
  // Author-placed grid: each step occupies one column, in declaration order.
  let x = MARGIN;
  const placed = steps.map((s) => {
    const box = { ...s, x, y: MARGIN };
    x += s.size.w + GRID_GAP;
    return box;
  });

  const byName = Object.fromEntries(placed.map((p) => [p.name, p]));
  const src = byName[edge.from.screen];
  const dst = byName[edge.to];

  // The edge source is an ELEMENT inside a screen. Its rect comes from the
  // manifest and is screen-local, so it is offset by the screen's grid position.
  const a = src.anchors[edge.from.element];
  if (!a)
    throw new Error(
      `no anchor '${edge.from.element}' in '${edge.from.screen}'; ` +
        `have: ${Object.keys(src.anchors).join(", ")}`
    );

  const from = {
    x: src.x + a.x,
    y: src.y + a.y + a.h / 2,
    w: a.w,
  };
  const to = { x: dst.x, y: dst.y + dst.size.h / 2 };

  const totalW = x - GRID_GAP + MARGIN;
  const totalH = Math.max(...placed.map((p) => p.size.h)) + MARGIN * 2;

  return { placed, from, to, a, src, totalW, totalH };
}

// --- Emit --------------------------------------------------------------------

function emit(flow, edgeLabel) {
  const { placed, from, to, a, src, totalW, totalH } = flow;
  const pts = route(from, to);
  const mid = pts[1];

  const frames = placed
    .map(
      (p) => `
  <div class="node" style="left:${p.x}px;top:${p.y}px;width:${p.size.w}px">
    ${p.html}
  </div>`
    )
    .join("");

  // Highlight the addressed control, so the manifest's arithmetic is visible
  // against the real browser layout rather than merely asserted.
  const hl = `
  <div class="anchor-hl" style="left:${src.x + a.x}px;top:${src.y + a.y}px;
       width:${a.w}px;height:${a.h}px"></div>`;

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Flow spike</title><style>
  body { margin:0; background:#e8e8e8; font-family:system-ui,sans-serif; }
  .canvas { position:relative; width:${totalW}px; height:${totalH}px; }
  .node { position:absolute; }
  .node .screen { margin:0 !important; }
  .anchor-hl { position:absolute; border:2px solid #d33; border-radius:4px;
               box-shadow:0 0 0 3px rgba(221,51,51,.18); pointer-events:none; }
  svg { position:absolute; inset:0; width:100%; height:100%;
        pointer-events:none; overflow:visible; }
  .edge { stroke:#d33; stroke-width:2; fill:none; }
  .edge-label { font-size:12px; fill:#d33; font-weight:600; }
</style></head>
<body><div class="canvas">${frames}${hl}
  <svg>
    <defs><marker id="arw" viewBox="0 0 10 10" refX="9" refY="5"
      markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#d33"/></marker></defs>
    <polyline class="edge" points="${polyline(pts)}" marker-end="url(#arw)"/>
    <text class="edge-label" x="${mid.x + 6}" y="${mid.y - 8}">${edgeLabel}</text>
  </svg>
</div></body></html>`;
}

// --- Run ---------------------------------------------------------------------

function screenFrom(file, name) {
  const src = fs.readFileSync(path.join(__dirname, file), "utf8");
  return { name, ...manifest(src), html: render(parse(src)) };
}

function main() {
  const steps = [
    screenFrom("02menu.ui", "menu"),
    screenFrom("03sitters.ui", "sitters"),
  ];

  // The edge addresses the TABBAR ROW, not the SITTERS button inside it -- the
  // row-anchor model (see FINDINGS.md). The label carries the specificity that
  // the leaf anchor used to.
  const edge = { from: { screen: "menu", element: "col.4" }, to: "sitters" };
  const flow = buildFlow(steps, edge);
  const html = emit(flow, "tap SITTERS");

  const out = path.join(__dirname, "out.html");
  fs.writeFileSync(out, html);

  console.log("anchors in menu:", Object.keys(steps[0].anchors).join(", "));
  console.log(`edge source '${edge.from.element}':`,
    JSON.stringify(steps[0].anchors[edge.from.element]));
  console.log("menu size:", JSON.stringify(steps[0].size));
  console.log("wrote", out);
}

main();
