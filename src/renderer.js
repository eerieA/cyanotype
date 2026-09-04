// Renderer: AST -> a standalone HTML document.
//
// Layout is delegated to the browser's box model: `row`/`column` map to flexbox,
// so we never compute positions ourselves. Each node type knows how to emit its
// own markup + inline style;
// wireframe "look" (grey boxes, dashed borders) lives in one <style> block.

// --- Prop -> CSS helpers -----------------------------------------------------

const SIZE_TO_FONT = { sm: "12px", md: "14px", lg: "18px", xl: "24px" };

// Collect the inline styles shared by layout containers (row/column).
function containerStyle(props, direction) {
  const styles = [`display:flex`, `flex-direction:${direction}`];
  if (props.gap != null) styles.push(`gap:${Number(props.gap)}px`);
  if (props.padded) styles.push(`padding:16px`);
  if (props.pad != null) styles.push(`padding:${Number(props.pad)}px`);
  if (props.align) styles.push(`align-items:${props.align}`);
  if (props.justify) styles.push(`justify-content:${props.justify}`);
  return styles.join(";");
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}

// --- Per-type emitters -------------------------------------------------------
// Each returns an HTML string. Children are pre-rendered and passed in.

const emitters = {
  screen: (n, kids) =>
    `<div class="screen">${title(n)}<div class="screen-body">${kids}</div></div>`,

  column: (n, kids) =>
    `<div class="stack" style="${containerStyle(n.props, "column")}">${kids}</div>`,

  row: (n, kids) => {
    const fill = n.props.fill ? " stack-fill" : "";
    return `<div class="stack${fill}" style="${containerStyle(n.props, "row")}">${kids}</div>`;
  },

  box: (n, kids) =>
    `<div class="box" style="${containerStyle(n.props, "column")}">${kids}</div>`,

  text: (n) => {
    const font = SIZE_TO_FONT[n.props.size] || SIZE_TO_FONT.md;
    return `<span class="text" style="font-size:${font}">${esc(n.label ?? "")}</span>`;
  },

  button: (n) => {
    const variant = n.props.variant === "primary" ? " btn-primary" : "";
    return `<button class="btn${variant}">${esc(n.label ?? "Button")}</button>`;
  },

  input: (n) =>
    `<div class="input">${esc(n.props.placeholder ?? "")}</div>`,

  image: (n) => {
    const w = Number(n.props.w ?? 120);
    const h = Number(n.props.h ?? 80);
    return `<div class="image" style="width:${w}px;height:${h}px">${esc(n.label ?? "image")}</div>`;
  },
};

function title(n) {
  return n.label
    ? `<div class="screen-title">${esc(n.label)}</div>`
    : "";
}

function renderNode(node) {
  if (node.type === "__root__")
    return node.children.map(renderNode).join("");
  const emit = emitters[node.type];
  if (!emit) throw new Error(`Unknown node type: ${node.type}`);
  const kids = node.children.map(renderNode).join("");
  return emit(node, kids);
}

const STYLESHEET = `
  * { box-sizing: border-box; font-family: system-ui, sans-serif; }
  body { margin: 0; padding: 32px; background: #f0f0f0; }
  .screen { width: 375px; margin: 0 auto; background: #fff;
            border: 1px solid #ccc; border-radius: 8px; overflow: hidden; }
  .screen-title { padding: 8px 16px; font-weight: 600; font-size: 13px;
                  color: #666; background: #fafafa; border-bottom: 1px solid #eee; }
  .screen-body { padding: 16px; }
  .stack { min-width: 0; }
  .box { border: 1px dashed #bbb; padding: 12px; border-radius: 4px; }
  .text { color: #333; }
  /* A too-long label is truncated by the browser rather than overflowing its
     button. min-width:0 is what lets a flex item shrink below its content
     width; without it the ellipsis never engages. */
  .btn { min-width: 0; overflow: hidden; text-overflow: ellipsis;
         white-space: nowrap;
         padding: 8px 16px; border: 1px solid #999; border-radius: 4px;
         background: #eee; color: #333; cursor: pointer; font-size: 14px; }
  /* In a fill row, children divide the row evenly instead of shrink-wrapping
     — a nav bar's items span the bar as they do in a real UI. Opt-in, because a
     row of actions (Cancel / Sign in) wants the opposite and relies on
     justify: to place its shrink-wrapped buttons. */
  .stack-fill > * { flex: 1; }
  /* A filled button gets its width from the row, so its horizontal padding is
     no longer holding the button open — it only steals room from the label and
     makes the ellipsis engage early ("HO…" on a 70px tab). */
  .stack-fill > .btn { padding-left: 6px; padding-right: 6px; text-align: center; }
  .btn-primary { background: #3355dd; border-color: #3355dd; color: #fff; }
  .input { padding: 8px 10px; border: 1px solid #bbb; border-radius: 4px;
           color: #999; background: #fff; font-size: 14px; }
  .image { display: flex; align-items: center; justify-content: center;
           background: #ddd; color: #888; font-size: 12px; border-radius: 4px; }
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
