// The component registry: one entry per type, the single source of truth for
// what the language contains. Validation reads `role`, `label`, `children` and
// `props`; the renderer calls `render(node, kids, ctx)`, where `kids` is the
// pre-rendered children and `ctx` carries the helpers from ./style.js.
//
// Each entry records what the renderer does, not what the role table in
// docs/engineering/architecture.md §2 would ideally allow. Where the two
// differ, the entry follows the renderer and says so.
//
// Prop schemas: { type: 'flag' } is a bare word, { type: 'number' } and
// { type: 'string' } take any value of that kind, { enum: [...] } takes one of
// the listed words. Defaults stay in `render`, the only place that reads them.

// row, column and box share containerStyle(), so they share its props.
const STACK_PROPS = {
  gap: { type: "number" },
  padded: { type: "flag" },
  pad: { type: "number" },
  // Passed through to CSS unchecked, so any string the CSS property accepts.
  align: { type: "string" },
  justify: { type: "string" },
};

const registry = {
  screen: {
    role: "screen",
    // Optional, not required as §2 says: an unlabelled screen renders without
    // a title bar.
    label: "optional",
    // Any number of children, not §2's exactly one: the renderer stacks them.
    children: true,
    props: {},
    render: (n, kids, ctx) => {
      const title = n.label ? `<div class="screen-title">${ctx.esc(n.label)}</div>` : "";
      return `<div class="screen">${title}<div class="screen-body">${kids}</div></div>`;
    },
  },

  column: {
    role: "container",
    label: "none",
    children: true,
    props: STACK_PROPS,
    render: (n, kids, ctx) =>
      `<div class="stack" style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  row: {
    role: "container",
    label: "none",
    children: true,
    props: {
      ...STACK_PROPS,
      // Children divide the row evenly. How a filled row narrows its buttons'
      // padding is the stylesheet's `.stack-fill > .btn` rule, not this entry's.
      fill: { type: "flag" },
    },
    render: (n, kids, ctx) => {
      const fill = n.props.fill ? " stack-fill" : "";
      return `<div class="stack${fill}" style="${ctx.containerStyle(n.props, "row")}">${kids}</div>`;
    },
  },

  box: {
    role: "container",
    label: "none",
    children: true,
    props: STACK_PROPS,
    render: (n, kids, ctx) =>
      `<div class="box" style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  text: {
    role: "display",
    label: "optional",
    children: false,
    props: {
      size: { enum: ["sm", "md", "lg", "xl"] },
    },
    render: (n, kids, ctx) => {
      const font = ctx.SIZE_TO_FONT[n.props.size] || ctx.SIZE_TO_FONT.md;
      return `<span class="text" style="font-size:${font}px">${ctx.esc(n.label ?? "")}</span>`;
    },
  },

  button: {
    role: "control",
    label: "optional",
    children: false,
    props: {
      variant: { enum: ["default", "primary"] },
    },
    render: (n, kids, ctx) => {
      const variant = n.props.variant === "primary" ? " btn-primary" : "";
      return `<button class="btn${variant}">${ctx.esc(n.label ?? "Button")}</button>`;
    },
  },

  input: {
    role: "control",
    // None, not the Control role's optional: the field shows its placeholder,
    // and a label would be parsed and dropped.
    label: "none",
    children: false,
    props: {
      placeholder: { type: "string" },
    },
    render: (n, kids, ctx) =>
      `<div class="input">${ctx.esc(n.props.placeholder ?? "")}</div>`,
  },

  image: {
    role: "display",
    label: "optional",
    children: false,
    props: {
      w: { type: "number" },
      h: { type: "number" },
    },
    render: (n, kids, ctx) => {
      const w = Number(n.props.w ?? 120);
      const h = Number(n.props.h ?? 80);
      return `<div class="image" style="width:${w}px;height:${h}px">${ctx.esc(n.label ?? "image")}</div>`;
    },
  },
};

module.exports = { registry };
