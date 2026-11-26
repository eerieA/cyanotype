// Renderer: AST -> a standalone HTML document.
//
// Layout is delegated to the browser's box model: `row`/`column` map to flexbox,
// so we never compute positions ourselves. Each node type's markup comes from
// its entry in components/registry.js; the wireframe "look" (grey boxes, dashed
// borders) lives in one <style> block.

const style = require("./components/style");
const { registry } = require("./components/registry");
const {
  TITLE_FONT, CONTROL_FONT,
  SCREEN_W, SCREEN_BORDER, SCREEN_PAD, TITLE_PAD_Y, TITLE_RULE, BOX_PAD, BOX_BORDER,
  CONTROL_PAD_Y, CONTROL_BORDER,
} = style;

// What every registry entry's render() receives as `ctx`.
const ctx = {
  esc: style.esc,
  containerStyle: style.containerStyle,
  gridStyle: style.gridStyle,
  icon: style.icon,
  SIZE_TO_FONT: style.SIZE_TO_FONT,
};

function renderNode(node, parentEntry) {
  if (node.type === "__root__")
    return node.children.map((c) => renderNode(c, null)).join("");
  const entry = registry[node.type];
  if (!entry) throw new Error(`Unknown node type: ${node.type}`);
  const kids = node.children.map((c) => renderNode(c, entry)).join("");
  const html = wrapForParent(entry.render(node, kids, ctx), node, parentEntry);
  // x: copies are identical, so one rendering serves them all.
  return html.repeat(node.repeat);
}

// Apply the styles of the props this node's parent grants it (`childProps` in
// components/registry.js). A wrapper, because the node's own render cannot see
// its parent; no wrapper when the parent grants no styled prop, so a tree
// without such parents renders exactly as before.
function wrapForParent(html, node, parentEntry) {
  const styles = Object.entries(parentEntry?.childProps ?? {})
    .filter(([, schema]) => schema.style)
    .map(([key, schema]) => schema.style(node.props[key]));
  return styles.length ? `<div style="${styles.join(";")}">${html}</div>` : html;
}

const STYLESHEET = `
  * { box-sizing: border-box; font-family: system-ui, sans-serif; }
  body { margin: 0; padding: 32px; background: #f0f0f0; }
  .screen { width: ${SCREEN_W}px; margin: 0 auto; background: #fff;
            border: ${SCREEN_BORDER}px solid #ccc; border-radius: 8px; overflow: hidden; }
  .screen-title { padding: ${TITLE_PAD_Y}px 16px; font-weight: 600; font-size: ${TITLE_FONT}px;
                  color: #666; background: #fafafa; border-bottom: ${TITLE_RULE}px solid #eee; }
  .screen-body { padding: ${SCREEN_PAD}px; }
  .stack { min-width: 0; }
  .card { border: ${BOX_BORDER}px solid #bbb; padding: ${BOX_PAD}px; border-radius: 8px;
          background: #fff; min-width: 0; }
  .box { border: ${BOX_BORDER}px dashed #bbb; padding: ${BOX_PAD}px; border-radius: 4px; }
  .text { color: #333; }
  /* A too-long label is truncated by the browser rather than overflowing its
     button. min-width:0 is what lets a flex item shrink below its content
     width; without it the ellipsis never engages. */
  .btn { min-width: 0; overflow: hidden; text-overflow: ellipsis;
         white-space: nowrap;
         padding: ${CONTROL_PAD_Y}px 16px; border: ${CONTROL_BORDER}px solid #999; border-radius: 4px;
         background: #eee; color: #333; cursor: pointer; font-size: ${CONTROL_FONT}px; }
  /* In a fill row, children divide the row evenly instead of shrink-wrapping
     - a nav bar's items span the bar as they do in a real UI. Opt-in, because a
     row of actions (Cancel / Sign in) wants the opposite and relies on
     justify: to place its shrink-wrapped buttons. */
  .stack-fill > * { flex: 1; }
  /* A filled button gets its width from the row, so its horizontal padding is
     no longer holding the button open - it only steals room from the label and
     makes the ellipsis engage early ("HO…" on a 70px tab). */
  .stack-fill > .btn { padding-left: 6px; padding-right: 6px; text-align: center; }
  .btn-primary { background: #3355dd; border-color: #3355dd; color: #fff; }
  .input { padding: ${CONTROL_PAD_Y}px 10px; border: ${CONTROL_BORDER}px solid #bbb; border-radius: 4px;
           color: #999; background: #fff; font-size: ${CONTROL_FONT}px; }
  .image { display: flex; align-items: center; justify-content: center;
           background: #ddd; color: #888; font-size: 12px; border-radius: 4px; }
  .heading { font-weight: 600; color: #222; }
  /* The neutral glyph every icon name draws as (components/style.js icon()). */
  .icon { display: inline-block; flex: none; width: 16px; height: 16px;
          border: 1.5px solid #888; border-radius: 4px; }
  .placeholder { display: flex; align-items: center; justify-content: center;
                 min-height: 48px; min-width: 64px; padding: 8px; border: 1px dashed #aaa;
                 border-radius: 4px; color: #888; font-size: 12px;
                 background: repeating-linear-gradient(45deg, #f4f4f4 0 6px, #e9e9e9 6px 12px); }
  /* fit-content: a pill keeps its own width in a column that would stretch it. */
  .badge { width: fit-content; padding: 2px 8px; border-radius: 999px; background: #e4e4e4;
           color: #444; font-size: 12px; white-space: nowrap; }
  .avatar { flex: none; width: 32px; height: 32px; border-radius: 50%; background: #ccc; }
  .link { width: fit-content; color: #3355dd; text-decoration: underline;
          font-size: ${CONTROL_FONT}px; white-space: nowrap; }
  .tab { display: inline-flex; align-items: center; gap: 6px; min-width: 0;
         font-size: ${CONTROL_FONT}px; color: #666; white-space: nowrap; }
  .tab-active { color: #111; font-weight: 600; text-decoration: underline; }
  .search { display: flex; align-items: center; justify-content: space-between; gap: 8px;
            border-radius: 999px; }
  .checkbox { display: inline-flex; align-items: center; gap: 8px;
              font-size: ${CONTROL_FONT}px; color: #333; }
  .check { flex: none; width: 14px; height: 14px; border: 1px solid #888; border-radius: 3px; }
  .check-on { background: #555; border-color: #555; }
  .stattile { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: ${BOX_PAD}px;
              border: 1px solid #ddd; border-radius: 6px; }
  .stattile-label { font-size: 12px; color: #777; }
  .stattile-value { font-weight: 600; color: #222; }
  /* The first child (the logo, in both navbars) holds the left; the rest
     gather on the right. */
  .navbar { display: flex; align-items: center; gap: 16px; padding: 8px 16px;
            border-bottom: 1px solid #ddd; }
  .navbar > :first-child { margin-right: auto; }
  .banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
            gap: 12px; padding: 8px 16px; background: #e8e8e8; color: #444; font-size: 12px; }
`;

function render(ast) {
  const body = renderNode(ast);
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Wireframe</title><style>${STYLESHEET}</style></head>
<body>${body}</body>
</html>`;
}

module.exports = { render };
