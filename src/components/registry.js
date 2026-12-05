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
// `children` is false (a leaf), true (any), a number (at most that many) or a
// list of the types allowed.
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
// beneath an x:, which the validator checks. A leaf taking it draws its label
// through ctx.vary(label, ctx.copy), which varies the label's numerals by copy
// and leaves its words as written (components/style.js).
const VARIES = { type: "flag" };

// Where each `anchor:` value pins a child, inset from the canvas edge.
const INSET = "24px";
const ANCHORS = {
  "top-left": `top:${INSET};left:${INSET}`,
  "top": `top:${INSET};left:50%;transform:translateX(-50%)`,
  "top-right": `top:${INSET};right:${INSET}`,
  "left": `top:50%;left:${INSET};transform:translateY(-50%)`,
  "center": `top:50%;left:50%;transform:translate(-50%,-50%)`,
  "right": `top:50%;right:${INSET};transform:translateY(-50%)`,
  "bottom-left": `bottom:${INSET};left:${INSET}`,
  "bottom": `bottom:${INSET};left:50%;transform:translateX(-50%)`,
  "bottom-right": `bottom:${INSET};right:${INSET}`,
};

// The label a leaf draws: varied per copy when it carries `varies`.
const labelOf = (n, ctx) => (n.props.varies ? ctx.vary(n.label, ctx.copy) : n.label);

// The clock, signal, wifi and battery strip. The time is the conventional
// placeholder, not content: the strip says "this is a phone", nothing more.
const STATUSBAR = (ctx) =>
  `<div class="statusbar"><span>9:41</span>`
  + `<span class="statusbar-icons">${ctx.icon("signal")}${ctx.icon("wifi")}${ctx.icon("battery")}</span></div>`;

const registry = {
  screen: {
    role: "screen",
    // Optional, not required as §2 says: an unlabelled screen renders without
    // a title bar.
    label: "optional",
    // Any number of children, not §2's exactly one: the renderer stacks them.
    children: true,
    props: {
      frame: { enum: ["desktop", "tablet", "phone", "watch"] },
      statusbar: { type: "flag" },
    },
    childProps: {
      // Pins the child to one of nine canvas positions, over the in-flow
      // content (the depth order of component-scope.md §3.0).
      anchor: {
        enum: Object.keys(ANCHORS),
        style: (pos) => pos && `position:absolute;z-index:1;${ANCHORS[pos]}`,
      },
    },
    render: (n, kids, ctx) => {
      const frame = ctx.FRAMES[n.props.frame];
      if (!frame) {
        const title = n.label ? `<div class="screen-title">${ctx.esc(n.label)}</div>` : "";
        return `<div class="screen">${title}<div class="screen-body">${kids}</div></div>`;
      }
      // A framed screen is a device canvas: its label names it from outside,
      // as a caption over the bezel, because a title bar inside would draw over
      // the screen's own bars (an appbar repeats the name in the corpus).
      const name = n.label ? `<figcaption class="frame-name">${ctx.esc(n.label)}</figcaption>` : "";
      const statusbar = n.props.statusbar ? STATUSBAR(ctx) : "";
      const size = `width:${frame.w}px;min-height:${frame.h}px`;
      return `<figure class="frame">${name}<div class="screen frame-${n.props.frame}" style="${size}">`
        + `<div class="screen-body">${statusbar}${kids}</div></div></figure>`;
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
      // child needs to know the others' spans. The wrapper is a one-cell grid
      // so the child fills its column's full height as well as its width: a
      // placeholder beside a tall region becomes a tall panel.
      span: {
        type: "number",
        style: (span = 1) =>
          `flex:${Number(span)} 1 0;min-width:0;display:grid;grid-template-columns:minmax(0,1fr)`,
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

  // A full-width band of the page, set apart from the bands around it.
  section: {
    role: "container",
    label: "none",
    children: true,
    props: STACK_PROPS,
    render: (n, kids, ctx) =>
      `<div class="section" style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  // The page's closing band. A container rather than a composite because its
  // contents vary; what the type adds is that the band is the page's end.
  footer: {
    role: "container",
    label: "none",
    children: true,
    props: STACK_PROPS,
    render: (n, kids, ctx) =>
      `<div class="footer" style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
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
      return `<span class="text" style="font-size:${font}px">${ctx.esc(labelOf(n, ctx) ?? "")}</span>`;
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
      // underline: a label-over-line field, as in ecommerce/06's payment form.
      variant: { enum: ["default", "underline"] },
    },
    render: (n, kids, ctx) => {
      const variant = n.props.variant === "underline" ? " input-underline" : "";
      return `<div class="input${variant}">${ctx.esc(n.props.placeholder ?? "")}</div>`;
    },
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
    render: (n, kids, ctx) => `<span class="badge">${ctx.esc(labelOf(n, ctx))}</span>`,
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

  // One collapsible group. Its children are its expanded content, drawn only
  // when it is `open`, so two screens differing in which group is open differ
  // by one flag.
  accordion: {
    role: "composite",
    label: "required",
    children: true,
    props: {},
    flags: ["open"],
    render: (n, kids, ctx) => {
      const open = n.props.open ? " accordion-open" : "";
      const body = n.props.open ? `<div class="accordion-body">${kids}</div>` : "";
      return `<div class="accordion${open}"><div class="accordion-head"><span>${ctx.esc(n.label)}</span>`
        + `<span class="chevron"></span></div>${body}</div>`;
    },
  },

  chip: {
    role: "control",
    label: "required",
    children: false,
    props: {},
    flags: ["selected"],
    render: (n, kids, ctx) => {
      const selected = n.props.selected ? " chip-selected" : "";
      return `<span class="chip${selected}">${ctx.esc(n.label)}</span>`;
    },
  },

  // A label and at most one child, the control or value it names. With no
  // child it is an empty labelled slot.
  field: {
    role: "composite",
    label: "required",
    children: 1,
    props: {},
    render: (n, kids, ctx) =>
      `<div class="field"><span class="field-label">${ctx.esc(n.label)}</span>${kids}</div>`,
  },

  // Transient feedback with no speaker: one event, one or more lines. Written
  // under `screen`, it is placed by the renderer: `layer: "overlay"` gathers a
  // screen's toasts into one column drawn over everything else
  // (component-scope.md §3.0's depth order). Written inside another group, it
  // is drawn there, beside what raised it (§3.4).
  toast: {
    role: "composite",
    label: "none",
    children: ["text"],
    props: {},
    layer: "overlay",
    render: (n, kids) => `<div class="toast">${kids}</div>`,
  },

  // A game object with an authored face: the rank is the label, the suit an
  // icon:. A UI `card` is a different type (component-scope.md §3.7).
  playingcard: {
    role: "display",
    label: "required",
    children: false,
    props: { icon: { type: "string" } },
    flags: ["selected"],
    render: (n, kids, ctx) => {
      const selected = n.props.selected ? " playingcard-selected" : "";
      const suit = n.props.icon ? ctx.icon(n.props.icon) : "";
      return `<div class="playingcard${selected}"><span class="playingcard-rank">${ctx.esc(n.label)}</span>${suit}</div>`;
    },
  },

  // Mobile back-navigation: a back arrow and the centred title. The arrow
  // follows from the identity, so it is never written.
  appbar: {
    role: "composite",
    label: "required",
    children: false,
    props: {},
    render: (n, kids, ctx) =>
      `<div class="appbar">${ctx.icon("back")}<span class="appbar-title">${ctx.esc(n.label)}</span><span></span></div>`,
  },

  // Pinned to the bottom of the screen because it is a bottomnav, so it takes
  // no anchor: (the stylesheet pushes it down a framed screen's canvas).
  bottomnav: {
    role: "composite",
    label: "none",
    children: ["tab"],
    props: {},
    render: (n, kids) => `<div class="bottomnav">${kids}</div>`,
  },

  // Stars, value and caption, and nothing else (component-scope.md §3.2). Out
  // of 5; an unwritten value is unrated.
  rating: {
    role: "display",
    label: "optional",
    children: false,
    props: {
      value: { type: "number" },
      compact: { type: "flag" },
    },
    render: (n, kids, ctx) => {
      const value = n.props.value;
      const caption = n.label ? `<span class="rating-caption">${ctx.esc(n.label)}</span>` : "";
      if (n.props.compact) {
        const readout = value == null ? "no rating" : `${value}/5`;
        return `<span class="rating rating-compact"><span>&#9734; ${readout}</span>${caption}</span>`;
      }
      const filled = value == null ? 0 : ctx.fillPercent(value, 5);
      return `<span class="rating"><span class="stars">&#9734;&#9734;&#9734;&#9734;&#9734;`
        + `<span class="stars-fill" style="width:${filled}%">&#9733;&#9733;&#9733;&#9733;&#9733;</span></span>${caption}</span>`;
    },
  },

  // The side rail of an app: its tabs, with `text` section labels and
  // `divider`s between groups. How a tab sits here (icon beside, the active one
  // filled) is the stylesheet's.
  sidebar: {
    role: "composite",
    label: "none",
    children: true,
    props: {},
    render: (n, kids) => `<div class="sidebar">${kids}</div>`,
  },

  divider: {
    role: "display",
    label: "none",
    children: false,
    props: {},
    render: () => `<hr class="divider">`,
  },

  // A closed dropdown: the label is the current choice.
  select: {
    role: "control",
    label: "required",
    children: false,
    props: {},
    render: (n, kids, ctx) =>
      `<span class="select"><span>${ctx.esc(n.label)}</span><span class="chevron"></span></span>`,
  },

  // The label is the item's title, an optional icon: leads it, and the
  // children are the rest of the row. A control among them sits at the row's
  // trailing edge, which is the stylesheet's `.listitem > .btn` rule.
  listitem: {
    role: "composite",
    label: "required",
    children: true,
    props: { icon: { type: "string" } },
    render: (n, kids, ctx) => {
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      return `<div class="listitem">${icon}<span class="listitem-title">${ctx.esc(n.label)}</span>${kids}</div>`;
    },
  },

  // Rows of cells aligned into columns, the first row drawn as the header
  // (component-scope.md §3.4). The column count is the first row's cells, so
  // every row lays its cells on the same tracks.
  table: {
    role: "composite",
    label: "none",
    children: ["row"],
    props: {},
    render: (n, kids) => {
      const header = n.children[0];
      const cols = header ? header.children.reduce((sum, c) => sum + c.repeat, 0) : 1;
      return `<div class="table" style="grid-template-columns:repeat(${Math.max(cols, 1)},auto)">${kids}</div>`;
    },
  },

  // One proportion of one thing, out of 100: the value is the content, drawn
  // as a partial fill with its percentage. The label is the caption; the
  // legend, as `chart`'s, names the track and then the fill.
  progressbar: {
    role: "display",
    label: "optional",
    children: false,
    props: {
      value: { type: "number" },
      kind: { enum: ["bar", "ring"] },
      legend: { type: "string" },
    },
    render: (n, kids, ctx) => {
      const filled = n.props.value == null ? 0 : ctx.fillPercent(n.props.value, 100);
      const caption = n.label ? `<span class="progress-caption">${ctx.esc(n.label)}</span>` : "";
      const readout = n.props.value == null ? "" : `<span class="progress-value">${ctx.esc(n.props.value)}%</span>`;
      const shape = n.props.kind === "ring"
        ? `<div class="progress-ring" style="--fill:${filled}%"><div class="progress-hub">${caption}${readout}</div></div>`
        : `<div class="progress-bar"><div class="progress-head">${caption}${readout}</div>`
          + `<div class="progress-track"><div class="progress-fill" style="width:${filled}%"></div></div></div>`;
      const legend = legendOf(listOf(n.props.legend), ctx);
      return legend ? `<div class="progress">${shape}${legend}</div>` : shape;
    },
  },

  // "A chart lives here": a schematic shape, never plotted (component-scope.md
  // §3.2). What the author writes is the text, the legend's series, the axis
  // labels and one callout; the renderer invents the shape between them. A
  // donut's label is its centre readout.
  chart: {
    role: "display",
    label: "optional",
    children: false,
    props: {
      kind: { enum: ["bar", "line", "donut", "spark"] },
      legend: { type: "string" },
      axis: { type: "string" },
      callout: { type: "string" },
    },
    render: (n, kids, ctx) => {
      const kind = n.props.kind ?? "bar";
      const series = listOf(n.props.legend);
      return `<div class="chart">${legendOf(series, ctx)}${CHART_SHAPES[kind](n, Math.max(series.length, 1), ctx)}</div>`;
    },
  },
};

// --- Chart shapes --------------------------------------------------------------

// A legend or axis string's entries: comma-separated labels, placed in order
// and never read as data.
const listOf = (s) => (s ? String(s).split(",").map((e) => e.trim()).filter(Boolean) : []);

// Invented magnitudes, 0..1, read in order. Fixed rather than random so a
// screen renders the same every time.
const SHAPE = [0.55, 0.85, 0.4, 0.7, 0.3, 0.6, 0.9, 0.45, 0.75, 0.35, 0.65, 0.5];
const shapeAt = (i) => SHAPE[i % SHAPE.length];

// A legend: one key per entry, in the series shades, in order. Shared by
// `chart` and `progressbar`, whose track and fill are its first two shades.
const legendOf = (entries, ctx) =>
  entries.length
    ? `<div class="chart-legend">${entries.map((e, i) =>
      `<span><span class="chart-key" style="background:${shadeOf(i, ctx)}"></span>${ctx.esc(e)}</span>`).join("")}</div>`
    : "";

const shadeOf = (i, ctx) => ctx.SERIES_SHADES[i % ctx.SERIES_SHADES.length];

// Unwritten, an axis has five places: enough to read as a trend.
const axisOf = (n) => {
  const labels = listOf(n.props.axis);
  return labels.length ? labels : ["", "", "", "", ""];
};

// The callout is drawn over the middle place of the axis.
const calloutOf = (n, ctx, bottom) =>
  n.props.callout
    ? `<span class="chart-callout" style="bottom:calc(${bottom}% + 8px)">${ctx.esc(n.props.callout)}</span>`
    : "";

const axisRow = (labels, ctx) =>
  labels.some(Boolean)
    ? `<div class="chart-axis">${labels.map((l) => `<span>${ctx.esc(l)}</span>`).join("")}</div>`
    : "";

// A place's centre across the plot, in percent. The axis draws its labels in
// equal slots, so a point at a slot's centre sits over its label.
const slotCentre = (i, count) => ((i + 0.5) / count) * 100;

// A polyline through invented points, one per place, in a 100x100 box.
const linePoints = (count, offset) =>
  Array.from({ length: count }, (_, i) =>
    `${slotCentre(i, count)},${100 - shapeAt(i + offset) * 100}`).join(" ");

const CHART_SHAPES = {
  bar: (n, seriesCount, ctx) => {
    const labels = axisOf(n);
    const middle = Math.floor((labels.length - 1) / 2);
    const groups = labels.map((_, g) => {
      const heights = Array.from({ length: seriesCount }, (_, s) => shapeAt(g * seriesCount + s) * 100);
      const bars = heights.map((h, s) =>
        `<span class="chart-bar" style="height:${h}%;background:${shadeOf(s, ctx)}"></span>`).join("");
      const callout = g === middle ? calloutOf(n, ctx, Math.max(...heights)) : "";
      return `<div class="chart-group">${bars}${callout}</div>`;
    }).join("");
    return `<div class="chart-plot">${groups}</div>${axisRow(labels, ctx)}`;
  },
  line: (n, seriesCount, ctx) => {
    const labels = axisOf(n);
    const middle = Math.floor((labels.length - 1) / 2);
    const lines = Array.from({ length: seriesCount }, (_, s) =>
      `<polyline points="${linePoints(labels.length, s * 3)}" stroke="${shadeOf(s, ctx)}"/>`).join("");
    const x = slotCentre(middle, labels.length);
    const callout = n.props.callout
      ? `<span class="chart-callout" style="left:${x}%;bottom:calc(${shapeAt(middle) * 100}% + 8px)">${ctx.esc(n.props.callout)}</span>`
      : "";
    return `<div class="chart-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${callout}</div>`
      + axisRow(labels, ctx);
  },
  donut: (n, seriesCount, ctx) => {
    // Shares invented from the shape, so that the series sum to the whole.
    const weights = Array.from({ length: seriesCount }, (_, s) => shapeAt(s) + 0.3);
    const total = weights.reduce((a, b) => a + b, 0);
    let at = 0;
    const stops = weights.map((w, s) => {
      const from = at;
      at += (w / total) * 100;
      return `${shadeOf(s, ctx)} ${from}% ${at}%`;
    }).join(",");
    const readout = n.label ? `<span class="chart-readout">${ctx.esc(n.label)}</span>` : "";
    return `<div class="chart-donut-ring" style="background:conic-gradient(${stops})"><div class="chart-donut-hub">${readout}</div></div>`;
  },
  spark: (n, seriesCount, ctx) =>
    `<svg class="chart-spark-line" viewBox="0 0 100 100" preserveAspectRatio="none">`
    + `<polyline points="${linePoints(8, 0)}" stroke="${shadeOf(1, ctx)}"/></svg>`,
};

module.exports = { registry };
