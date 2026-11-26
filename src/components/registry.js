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
//
// `childProps` are props a node takes because of its parent rather than its
// type: `span:` on any child of `columns`, `anchor:` on any child of `screen`.
// The parent declares them, so no child entry knows they exist. A child prop's
// `style(value)`, when it has one, is applied by the renderer to a wrapper
// around each child, since a child's `render` cannot see its parent. It is
// called for every child, with `undefined` where the prop is not written, so
// its default lives in the function.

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
    childProps: {
      // No style yet: accepted and not drawn until the card-phase acceptance
      // screen is built (docs/engineering/build-plan.md §5.3).
      anchor: {
        enum: [
          "top-left", "top", "top-right",
          "left", "center", "right",
          "bottom-left", "bottom", "bottom-right",
        ],
      },
    },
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

  columns: {
    role: "container",
    label: "none",
    children: true,
    props: {},
    childProps: {
      // A child's share of the width, as a ratio to its siblings' spans.
      // flex-basis 0 makes flex-grow divide the whole row by ratio, so no
      // child needs to know the others' spans.
      span: {
        type: "number",
        style: (span = 1) => `flex:${Number(span)} 1 0;min-width:0`,
      },
    },
    render: (n, kids) => `<div class="columns">${kids}</div>`,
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
      // Each copy of an x: subtree shows a different example value. Valid only
      // beneath an x:, which the validator checks. Drawn as written until the
      // ecommerce acceptance screen settles how a value varies
      // (docs/engineering/build-plan.md §5.3).
      varies: { type: "flag" },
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
