// Flow page: a validated flow file -> one standalone HTML page (ADR-007).
//
// Each flow is a section. Its screens sit in a CSS grid, a stage per column
// and the steps of a stage in its rows, so the browser places them and Node
// computes no geometry. Each screen's markup is renderScreen()'s, unchanged:
// the flow's own markup is the cell around it, which carries the node's name.
//
// Two JSON blocks travel with each flow. `.flow-edge-list` is the compiler's:
// every edge, its names already resolved (flow/validate.js). `.flow-anchors`
// is the anchor table, empty until the script (./draw.js) fills it on load
// with what it measured, one row per node's screen and per addressed control:
//
//   { node, x, y, w, h }              a node's screen
//   { node, from, x, y, w, h }        a control an edge leaves
//   { node, from, error }             a control the script could not find
//
// Boxes are in pixels from the flow section's top left. A DOM dump of the page
// prints the table, which is how the driver's smoke test reads it.

const { renderScreen, STOPS } = require("../renderer");
const { esc } = require("../components/style");
const { drawFlows } = require("./draw");

const FLOW_CSS = `
  .flow { position: relative; width: max-content; margin: 0 auto 48px; }
  .flow-name { margin: 0 0 24px; font-size: 16px; font-weight: 600; color: #444; }
  .flow-grid { display: grid; column-gap: 96px; row-gap: 48px; align-items: start; }
  .flow-edges { position: absolute; inset: 0; width: 100%; height: 100%;
                overflow: visible; pointer-events: none; }
  .flow-edge { fill: none; stroke: #555; stroke-width: 1.5; }
  .flow-dot, #flow-arrow path { fill: #555; }
`;

// The arrowhead every edge ends in, defined once for the page.
const ARROW = `<svg width="0" height="0" style="position:absolute"><defs>`
  + `<marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">`
  + `<path d="M0 0L10 5L0 10z"/></marker></defs></svg>`;

// JSON inside <script>: a "<" escaped, so no label can close the element.
const jsonBlock = (cls, value) =>
  `<script type="application/json" class="${cls}">${value === null ? "" : JSON.stringify(value).replace(/</g, "\\u003c")}</script>`;

function renderFlow(flow, screens) {
  const cells = [];
  const edges = [];
  flow.children.forEach((stage, col) =>
    stage.children.forEach((step, row) => {
      cells.push(`<div class="flow-node" data-node="${esc(step.label)}" style="grid-column:${col + 1};grid-row:${row + 1}">`
        + `${renderScreen(screens.get(step.label))}</div>`);
      for (const edge of step.children)
        edges.push({ node: step.label, ...(edge.props.from !== undefined && { from: edge.props.from }), to: edge.label });
    }));
  const name = flow.label === null ? "" : `<h2 class="flow-name">${esc(flow.label)}</h2>`;
  return `<section class="flow">${name}<div class="flow-grid">${cells.join("")}</div>`
    + `<svg class="flow-edges"></svg>${jsonBlock("flow-edge-list", edges)}${jsonBlock("flow-anchors", null)}</section>`;
}

function renderFlowPage(ast, fidelity = "lofi") {
  const sheet = STOPS[fidelity];
  if (!sheet) throw new Error(`Unknown fidelity stop: ${fidelity}`);
  const roots = ast.type === "__root__" ? ast.children : [ast];
  const screens = new Map(roots.filter((r) => r.type === "screen").map((s) => [s.label, s]));
  const flows = roots.filter((r) => r.type === "flow");
  const title = flows[0].label ?? "Flow";
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${esc(title)}</title><style>${sheet}${FLOW_CSS}</style></head>
<body>${ARROW}${flows.map((f) => renderFlow(f, screens)).join("")}
<script>window.addEventListener("load", ${drawFlows});</script>
</body>
</html>`;
}

module.exports = { renderFlowPage };
