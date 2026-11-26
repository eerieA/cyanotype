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
//
// `flags` opts an entry into state flags by name (`flags: ['active']`). A state
// flag (selected, checked, active, open, disabled) means one thing on every
// type that takes it, so it is granted by name rather than redeclared, and
// only where it means something: a `button` takes no `active`.

// The containers share the stacking props: containerStyle() and gridStyle()
// read the same set.
const STACK_PROPS = {
  gap: { type: "number" },
  padded: { type: "flag" },
  pad: { type: "number" },
  // Passed through to CSS unchecked, so any string the CSS property accepts.
  align: { type: "string" },
  justify: { type: "string" },
};

const SIZE = { enum: ["sm", "md", "lg", "xl"] };

// Each copy of an x: subtree shows a different example value. Valid only
// beneath an x:, which the validator checks. Drawn as written until the
// ecommerce acceptance screen settles how a value varies
// (docs/engineering/build-plan.md §5.3).
const VARIES = { type: "flag" };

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
    props: STACK_PROPS,
    childProps: {
      // A child's share of the width, as a ratio to its siblings' spans.
      // flex-basis 0 makes flex-grow divide the whole row by ratio, so no
      // child needs to know the others' spans.
      span: {
        type: "number",
        style: (span = 1) => `flex:${Number(span)} 1 0;min-width:0`,
      },
    },
    render: (n, kids, ctx) =>
      `<div class="columns" style="${ctx.containerStyle(n.props, "row")}">${kids}</div>`,
  },

  card: {
    role: "container",
    label: "none",
    children: true,
    props: STACK_PROPS,
    render: (n, kids, ctx) =>
      `<div class="card" style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  grid: {
    role: "container",
    label: "none",
    children: true,
    props: {
      ...STACK_PROPS,
      cols: { type: "number" },
    },
    // Unwritten, one column: a grid without `cols:` has said nothing about
    // how many fit across.
    render: (n, kids, ctx) =>
      `<div class="grid" style="${ctx.gridStyle(n.props, Number(n.props.cols ?? 1))}">${kids}</div>`,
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
      size: SIZE,
      varies: VARIES,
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
    // Unwritten, `w:` fills the container, which is what a bare `image` in a
    // card or a column means. Written, it is still capped at the container's
    // width, so an image never spills out of its parent.
    render: (n, kids, ctx) => {
      const w = n.props.w != null ? `${Number(n.props.w)}px` : "100%";
      const h = Number(n.props.h ?? 80);
      return `<div class="image" style="width:${w};max-width:100%;height:${h}px">${ctx.esc(n.label ?? "image")}</div>`;
    },
  },

  heading: {
    role: "display",
    label: "required",
    children: false,
    props: { size: SIZE },
    // Unwritten, lg: a heading outranks the text around it unless its author
    // says otherwise. Written, it shares text's scale, so a heading and a text
    // of one class are one size and differ in weight.
    render: (n, kids, ctx) => {
      const font = ctx.SIZE_TO_FONT[n.props.size ?? "lg"];
      return `<span class="heading" style="font-size:${font}px">${ctx.esc(n.label)}</span>`;
    },
  },

  icon: {
    role: "display",
    // The icon's name, from an open set: never checked, since an unknown name
    // still tells a reader what goes there.
    label: "required",
    children: false,
    props: {},
    render: (n, kids, ctx) => ctx.icon(n.label),
  },

  placeholder: {
    role: "display",
    label: "optional",
    children: false,
    props: {},
    render: (n, kids, ctx) => `<div class="placeholder">${ctx.esc(n.label ?? "")}</div>`,
  },

  badge: {
    role: "display",
    label: "required",
    children: false,
    props: { varies: VARIES },
    render: (n, kids, ctx) => `<span class="badge">${ctx.esc(n.label)}</span>`,
  },

  avatar: {
    role: "display",
    label: "none",
    children: false,
    props: {},
    render: () => `<span class="avatar"></span>`,
  },

  link: {
    role: "control",
    label: "required",
    children: false,
    props: {},
    render: (n, kids, ctx) => `<span class="link">${ctx.esc(n.label)}</span>`,
  },

  // An item of a navbar, sidebar or bottomnav. How it sits in each (bare label,
  // icon beside, icon above) is the stylesheet's, by parent.
  tab: {
    role: "control",
    label: "required",
    children: false,
    props: { icon: { type: "string" } },
    flags: ["active"],
    render: (n, kids, ctx) => {
      const active = n.props.active ? " tab-active" : "";
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      return `<span class="tab${active}">${icon}<span>${ctx.esc(n.label)}</span></span>`;
    },
  },

  search: {
    role: "control",
    // None, as for `input`: the field shows its placeholder.
    label: "none",
    children: false,
    props: {
      placeholder: { type: "string" },
      icon: { type: "string" },
    },
    render: (n, kids, ctx) => {
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      return `<div class="input search"><span>${ctx.esc(n.props.placeholder ?? "")}</span>${icon}</div>`;
    },
  },

  checkbox: {
    role: "control",
    label: "required",
    children: false,
    props: {},
    flags: ["checked"],
    render: (n, kids, ctx) => {
      const checked = n.props.checked ? " check-on" : "";
      return `<span class="checkbox"><span class="check${checked}"></span>${ctx.esc(n.label)}</span>`;
    },
  },

  // A label over a readout, the readout drawn as written and never plotted.
  stattile: {
    role: "composite",
    label: "required",
    children: false,
    props: {
      value: { type: "string" },
      icon: { type: "string" },
      size: SIZE,
    },
    // `size:` sizes the readout; unwritten it is lg, as for `heading`, since
    // the readout is what the tile is for.
    render: (n, kids, ctx) => {
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      const font = ctx.SIZE_TO_FONT[n.props.size ?? "lg"];
      const value = ctx.esc(n.props.value ?? "");
      return `<div class="stattile">${icon}<span class="stattile-label">${ctx.esc(n.label)}</span>`
        + `<span class="stattile-value" style="font-size:${font}px">${value}</span></div>`;
    },
  },

  navbar: {
    role: "composite",
    label: "none",
    children: true,
    props: {},
    render: (n, kids) => `<div class="navbar">${kids}</div>`,
  },

  // A full-width strip: its label is the message, its children follow it
  // (pet-sitting's "Join!" button).
  banner: {
    role: "composite",
    label: "required",
    children: true,
    props: {},
    render: (n, kids, ctx) =>
      `<div class="banner"><span>${ctx.esc(n.label)}</span>${kids}</div>`,
  },
};

module.exports = { registry };
