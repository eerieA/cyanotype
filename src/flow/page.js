// Flow page: a validated flow file -> one standalone HTML page (ADR-007).
//
// Each flow is a section. Its nodes sit in a CSS grid (placeNodes below), so
// the browser places them and Node computes no geometry. Each screen's markup
// is renderScreen()'s, unchanged: the flow's own markup is the node around it,
// which carries the node's name, and the step's caption under the screen: its
// id as a badge, its caption, the screen it is part of, and its notes. The caption takes the place of the
// name the screen draws itself, which the flow's stylesheet hides rather than
// the markup leaving out.
//
// Two JSON blocks travel with each flow. `.flow-edge-list` is the compiler's:
// every edge, its names already resolved (flow/validate.js). `.flow-anchors`
// is the anchor table, empty until the script (./draw.js) fills it on load
// with what it measured, one row per node and per addressed control:
//
//   { node, x, y, w, h }              a step's screen, or a decision's or terminal's shape
//   { node, from, x, y, w, h }        a control or region an edge leaves
//   { node, into, x, y, w, h }        one an edge ends at
//   { node, from, error }             one the script could not find (or into)
//
// Boxes are in pixels from the flow section's top left. A DOM dump of the page
// prints the table, which is how test/smoke.mjs reads it.

const { renderScreen } = require("../renderer");
const { rootsOf } = require("../parser");
const { STOPS } = require("../components/theme.css");
const { esc } = require("../components/style");
const { drawFlows } = require("./draw");

const FLOW_CSS = `
  .flow { position: relative; width: max-content; margin: 0 auto 48px; }
  .flow-name { margin: 0 0 24px; font-size: 16px; font-weight: 600; color: #444; }
  .flow-grid { display: grid; column-gap: 96px; row-gap: 48px; align-items: start; }
  .flow-stage { display: flex; align-items: center; gap: 8px; font-size: 18px; font-weight: 600; color: #222; }
  .flow-cell { display: flex; flex-direction: column; align-items: center; gap: 32px; }
  .flow-node .frame-name, .flow-node .screen-title { display: none; }
  .flow-shape { position: relative; display: flex; align-items: center; justify-content: center;
                box-sizing: border-box; text-align: center; font-size: 11px; font-weight: 600; color: #222; }
  .flow-shape span { position: relative; }
  /* A diamond is a square turned on its corner, which fits the shape's box, so
     an edge meets one of its points at the middle of a side. */
  .flow-decision { width: 128px; height: 128px; padding: 0 26px; }
  .flow-decision::before { content: ""; position: absolute; inset: 18.75px; transform: rotate(45deg);
                           border: 1.5px solid #555; border-radius: 6px; background: #fff; }
  /* A terminal is a card with a second behind it: where the flow goes on, out
     of the system. */
  .flow-terminal { width: 128px; min-height: 88px; padding: 12px; border: 1.5px solid #555; border-radius: 8px;
                   background: #fff; box-shadow: 5px 5px 0 -1.5px #fff, 5px 5px 0 0 #555; }
  /* The caption wraps at the screen's width rather than widening the cell. */
  .flow-caption { width: 0; min-width: 100%; margin-top: 24px; font-size: 13px; color: #444; }
  .flow-caption-head { display: flex; align-items: baseline; gap: 8px; font-weight: 600; color: #222; }
  .flow-id { flex: none; min-width: 20px; padding: 2px 6px; border-radius: 999px; text-align: center;
             font-size: 12px; background: var(--accent); color: #fff; }
  .flow-part { margin-top: 2px; font-style: italic; }
  .flow-notes { margin: 6px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; }
  /* On the page's colour, so an edge passes behind the text. */
  .flow-edge-label { position: absolute; transform: translate(-50%, -50%); padding: 0 4px; background: var(--page);
                     font-size: 12px; color: #444; white-space: nowrap; }
  .flow-edges { position: absolute; inset: 0; width: 100%; height: 100%;
                overflow: visible; pointer-events: none; }
  .flow-edge { fill: none; stroke: #555; stroke-width: 1.5; }
  .flow-dot, #flow-arrow path { fill: #555; }
`;

// What each stop changes in the flow's own drawing, after the screens' stop
// (components/theme.css.js STOPS). At wire a flow is drawn small, as its
// anchor draws one: each screen at a fraction of its size, its labels bars, while the
// flow's text keeps its size. zoom, not a transform, so the grid and the
// script both see the screen's smaller box. The caption keeps a width of its
// own, which a thumbnail is too narrow to wrap it at.
//
// The fraction is per frame: preset. A watch's canvas is half a phone's, so it
// is drawn at twice the scale, as wide as a phone's thumbnail and its caption,
// as HealthMes draws it. Its bezel is drawn half as thick, so that zoomed it
// weighs what a phone's does. Tablet and desktop keep the default until a flow
// drawn with one shows what it needs.
const FLOW_STOPS = {
  lofi: "",
  wire: `
  .flow-node > .frame, .flow-node > .screen { zoom: 0.4; }
  .flow-node > .frame:has(> .frame-watch) { zoom: 0.8; }
  .flow-node > .frame > .frame-watch { box-shadow: 0 0 0 4px #333; }
  .flow-node .flow-caption { min-width: 200px; }
  .flow-grid { column-gap: 72px; }
`,
  mid: "",
};
// One key per stop of STOPS: a stop missing here would print "undefined" into
// the page's stylesheet.
if (Object.keys(FLOW_STOPS).sort().join() !== Object.keys(STOPS).sort().join())
  throw new Error(`FLOW_STOPS has ${Object.keys(FLOW_STOPS).join(", ")}, but STOPS has ${Object.keys(STOPS).join(", ")}`);

// The arrowhead every edge ends in, defined once for the page.
const ARROW = `<svg width="0" height="0" style="position:absolute"><defs>`
  + `<marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">`
  + `<path d="M0 0L10 5L0 10z"/></marker></defs></svg>`;

// JSON inside <script>: a "<" escaped, so no label can close the element.
const jsonBlock = (cls, value) =>
  `<script type="application/json" class="${cls}">${value === null ? "" : JSON.stringify(value).replace(/</g, "\\u003c")}</script>`;

const badge = (id) => (id === undefined ? "" : `<span class="flow-id">${esc(id)}</span>`);
const drawnName = (node) => esc(node.props.caption ?? node.label);

// `nameOf` gives a screen's name as the flow draws it, which a step's caption:
// can change.
function renderStep(step, screen, nameOf) {
  const notes = step.children.filter((c) => c.type === "note").map((n) => `<li>${esc(n.label)}</li>`).join("");
  const whole = step.props["part-of"];
  const place = step.props.into;
  const caption = `<div class="flow-caption"><div class="flow-caption-head">${badge(step.props.id)}<span>${drawnName(step)}</span></div>`
    + (whole === undefined ? "" : `<div class="flow-part">Part of ${nameOf(String(whole))}${place === undefined ? "" : `, in ${esc(place)}`}</div>`)
    + (notes && `<ul class="flow-notes">${notes}</ul>`) + `</div>`;
  // Where a part goes, for the script to draw it at that region's width.
  const part = whole === undefined || place === undefined ? "" : ` data-part-of="${esc(whole)}" data-into="${esc(place)}"`;
  return `<div class="flow-node" data-node="${esc(step.label)}"${part}>${renderScreen(screen)}${caption}</div>`;
}

// A decision or a terminal: its name in a shape, which is the box an edge
// leaves and enters, as a screen is for a step.
const renderShape = (node) =>
  `<div class="flow-node" data-node="${esc(node.label)}">`
  + `<div class="flow-shape flow-${node.type}"><span>${drawnName(node)}</span></div></div>`;

// Every node's cell: a stage's steps and terminals in its own column, its
// decisions in a column of their own before it, which only a stage with
// decisions has. A node takes the row after the last one in its column, or the
// row its `row:` gives, and nodes in one cell stack in source order
// (component-scope.md §4.1). Columns and rows count from 0 here.
// Also returns each stage's first and last column, which its header spans.
// It places every child of each stage and trusts each `row:`, so a caller
// with a flow that has not validated must drop the rest first.
function placeNodes(flow) {
  const cells = new Map();
  const spans = [];
  let col = 0;
  for (const stage of flow.children) {
    const decisionCol = stage.children.some((n) => n.type === "decision") ? col++ : null;
    const nodeCol = col++;
    const last = new Map();
    for (const node of stage.children) {
      const c = node.type === "decision" ? decisionCol : nodeCol;
      const row = node.props.row === undefined ? (last.get(c) ?? -1) + 1 : node.props.row - 1;
      last.set(c, row);
      const key = `${c},${row}`;
      if (!cells.has(key)) cells.set(key, { col: c, row, nodes: [] });
      cells.get(key).nodes.push(node);
    }
    spans.push([decisionCol ?? nodeCol, nodeCol]);
  }
  return { cells: [...cells.values()], spans };
}

// A stage's header, over all its columns, when it has a label or an id.
function renderStageHeader(stage, [first, last]) {
  if (stage.label === null && stage.props.id === undefined) return "";
  return `<div class="flow-stage" style="grid-column:${first + 1}/${last + 2};grid-row:1">`
    + `${badge(stage.props.id)}<span>${esc(stage.label ?? "")}</span></div>`;
}

// The edge list's rows: the node an edge leaves, the control it leaves when
// or region it names, its target, the one it names there, and its label.
function edgesOf(node) {
  return node.children.filter((c) => c.type === "to").map((edge) => ({
    node: node.label,
    // As text, which draw.js matches a control's text against: `from:5` parses as a number.
    ...(edge.props.from !== undefined && { from: String(edge.props.from) }),
    to: edge.label,
    ...(edge.props.into !== undefined && { into: String(edge.props.into) }),
    ...(edge.props.label !== undefined && { label: edge.props.label }),
  }));
}

function renderFlow(flow, screens) {
  const { cells, spans } = placeNodes(flow);
  const headers = flow.children.map((stage, i) => renderStageHeader(stage, spans[i])).join("");
  const top = headers === "" ? 1 : 2;
  const steps = new Map(flow.children.flatMap((stage) => stage.children)
    .filter((n) => n.type === "step").map((n) => [n.label, n]));
  const nameOf = (screen) => (steps.has(screen) ? drawnName(steps.get(screen)) : esc(screen));
  const html = cells.map(({ col, row, nodes }) =>
    `<div class="flow-cell" data-col="${col}" style="grid-column:${col + 1};grid-row:${row + top}">`
    + nodes.map((n) => (n.type === "step" ? renderStep(n, screens.get(n.label), nameOf) : renderShape(n))).join("")
    + `</div>`);
  const edges = flow.children.flatMap((stage) => stage.children.flatMap(edgesOf));
  const name = flow.label === null ? "" : `<h2 class="flow-name">${esc(flow.label)}</h2>`;
  return `<section class="flow">${name}<div class="flow-grid">${headers}${html.join("")}</div>`
    + `<svg class="flow-edges"></svg>${jsonBlock("flow-edge-list", edges)}${jsonBlock("flow-anchors", null)}</section>`;
}

function renderFlowPage(ast, fidelity = "lofi") {
  const sheet = STOPS[fidelity];
  if (!sheet) throw new Error(`Unknown fidelity stop: ${fidelity}`);
  const roots = rootsOf(ast);
  const screens = new Map(roots.filter((r) => r.type === "screen").map((s) => [s.label, s]));
  const flows = roots.filter((r) => r.type === "flow");
  const title = flows[0].label ?? "Flow";
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${esc(title)}</title><style>${sheet}${FLOW_CSS}${FLOW_STOPS[fidelity]}</style></head>
<body>${ARROW}${flows.map((f) => renderFlow(f, screens)).join("")}
<script>window.addEventListener("load", ${drawFlows});</script>
</body>
</html>`;
}

module.exports = { renderFlowPage, placeNodes };
