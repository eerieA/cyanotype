// Renderer: AST -> a standalone HTML document.
//
// Layout is delegated to the browser's box model: `row`/`column` map to flexbox,
// so we never compute positions ourselves. Each node type's markup comes from
// its entry in components/registry.js; the wireframe "look" (grey boxes, dashed
// borders) is each fidelity stop's stylesheet, in components/theme.css.js.

const style = require("./components/style");
const { registry } = require("./components/registry");
const { STOPS } = require("./components/theme.css");

// What every registry entry's render() receives as `ctx`, less `copy`, which
// renderNode adds per node.
const helpers = {
  esc: style.esc,
  nameAttr: style.nameAttr,
  containerStyle: style.containerStyle,
  gridStyle: style.gridStyle,
  icon: style.icon,
  vary: style.vary,
  fillPercent: style.fillPercent,
  seriesShade: style.seriesShade,
  FRAMES: style.FRAMES,
};

// `copy` is which copy of its x: subtrees a node is drawn in, 0 outside any.
// It is the one value in ctx that differs between nodes, and only a `varies`
// leaf reads it. Nested x: copies are numbered through, so no two copies of
// an inner subtree share an index.
function renderNode(node, parentEntry, copy = 0) {
  if (node.type === "__root__")
    return node.children.map((c) => renderNode(c, null)).join("");
  let html = "";
  for (let i = 0; i < node.repeat; i++)
    html += renderCopy(node, parentEntry, copy * node.repeat + i);
  return html;
}

function renderCopy(node, parentEntry, copy) {
  const entry = registry[node.type];
  if (!entry) throw new Error(`Unknown node type: ${node.type}`);
  const kids = renderChildren(node, entry, copy);
  return wrapForParent(entry.render(withDefaults(node, entry), kids, { ...helpers, copy }), node, parentEntry);
}

// The node as its entry's render sees it: each prop the author did not write
// at its schema's `default:`, and an unwritten label at `labelDefault`, so no
// render repeats a default the registry declares.
function withDefaults(node, entry) {
  const defaults = Object.entries(entry.props)
    .filter(([, schema]) => schema.default !== undefined)
    .map(([key, schema]) => [key, schema.default]);
  return {
    ...node,
    props: { ...Object.fromEntries(defaults), ...node.props },
    label: node.label ?? entry.labelDefault ?? null,
  };
}

// Children in source order, except a screen's children whose entry is
// `layer: "overlay"` (toasts), which are gathered after the rest into one layer
// drawn over them. An overlay type written deeper is drawn in place: its
// author grouped it with what raised it. No overlay children, no layer, so
// other trees render exactly as before.
function renderChildren(node, entry, copy) {
  const flow = [];
  const overlay = [];
  for (const c of node.children) {
    const html = renderNode(c, entry, copy);
    const gathered = entry.role === "screen" && registry[c.type]?.layer === "overlay";
    (gathered ? overlay : flow).push(html);
  }
  const layer = overlay.length ? `<div class="overlay">${overlay.join("")}</div>` : "";
  return flow.join("") + layer;
}

// Apply the styles of the props this node's parent grants it (`childProps` in
// components/registry.js). A wrapper, because the node's own render cannot see
// its parent; no wrapper when the parent grants no styled prop, so a tree
// without such parents renders exactly as before.
function wrapForParent(html, node, parentEntry) {
  const styles = Object.entries(parentEntry?.childProps ?? {})
    .filter(([, schema]) => schema.style)
    .map(([key, schema]) => schema.style(node.props[key] ?? schema.default))
    .filter(Boolean); // a granted prop with no default and none written
  return styles.length ? `<div style="${styles.join(";")}">${html}</div>` : html;
}

function render(ast, fidelity = "lofi") {
  const sheet = STOPS[fidelity];
  if (!sheet) throw new Error(`Unknown fidelity stop: ${fidelity}`);
  const body = renderNode(ast);
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Wireframe</title><style>${sheet}</style></head>
<body>${body}</body>
</html>`;
}

// One screen's markup, as render() draws it into a page of its own. Layer 2
// places this, unchanged, in a flow page (flow/page.js).
const renderScreen = (screen) => renderNode(screen);

module.exports = { render, renderScreen };
