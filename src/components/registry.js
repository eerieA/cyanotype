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
// the listed words.
//
// Every entry and every prop carries a `doc`, the author-facing prose
// docs-gen prints. A prop also says what happens when it is not written:
// `default:` when that is a value, which the renderer fills in so no other
// code repeats it, or `unset:` when it is a behaviour rather than a value
// ("fills the container"), which only docs-gen reads. A flag needs neither:
// unwritten, it is off. An entry that takes a label says what it is in
// `labelDoc`, and an optional label's `labelDefault` is filled in the same way
// as a prop's `default:`.
//
// An entry whose use needs context to show (what it sits in, or what its
// children write) carries an `example`: a whole document that uses it, which
// docs-gen prints and checks compiles.
//
// `childProps` are props a node takes because of its parent rather than its
// type: `span:` on any child of `columns`, `column` or `sidebar`, `anchor:` on any
// child of `screen`.
// The parent declares them, so no child entry knows they exist. A child prop's
// `style(value)`, when it has one, is applied by the renderer to a wrapper
// around each child, since a child's `render` cannot see its parent. It is
// called for every child, with the prop's `default:` where the prop is not
// written, or `undefined` if it has none.
//
// `children` is false (a leaf), true (any), a number (at most that many) or a
// list of the types allowed.
//
// `flags` opts an entry into state flags by name (`flags: ['active']`). A state
// flag (selected, checked, active, open, closed, disabled) means one thing on every
// type that takes it, so it is granted by name rather than redeclared, and
// only where it means something: a `button` takes no `active`.

// The containers share the stacking props: containerStyle() and gridStyle()
// read the same set.
const STACK_PROPS = {
  gap: {
    type: "number",
    doc: "Space between children, in px.",
    unset: "children touch",
  },
  padded: {
    type: "flag",
    doc: "Pads the inside by the standard amount, which each fidelity stop draws at its own size.",
  },
  pad: {
    type: "number",
    doc: "Padding inside, in px. Wins over `padded`.",
    unset: "no padding, unless `padded`",
  },
  // Passed through to CSS unchecked, so any string the CSS property accepts.
  align: {
    type: "string",
    doc: "Where children sit across the stacking direction: any CSS `align-items` value, such as `center`, `flex-start` or `flex-end`.",
    unset: "stretched to fill",
  },
  justify: {
    type: "string",
    doc: "Where children sit along the stacking direction when they leave room: any CSS `justify-content` value, such as `center`, `flex-end` or `space-between`.",
    unset: "packed at the start",
  },
};

// The types that lay out a region of a screen take a name for it, and so do the
// text fields, `input` and `search`. They have no label, so this is what a flow can find one by (ADR-006). It is never drawn:
// ctx.nameAttr writes it into the markup, for the flow page's script.
const REGION_PROPS = {
  name: {
    type: "string",
    doc: "Names this part of the screen, so that a flow can refer to it. Never drawn.",
    unset: "no name",
  },
};

// A stacked child's share of the height, on any child of `column` or `sidebar`.
// It has no default, so an unwritten one adds no wrapper. A child is never
// shorter than its content, and the one-cell grid makes it fill its share.
const HEIGHT_SHARE = {
  span: {
    type: "number",
    doc: "This child's share of the height left over, as a ratio to its siblings' spans, "
      + "such as two panes that divide a window.",
    unset: "its content's height",
    style: (span) => span && `flex:${Number(span)} 1 0;display:grid;grid-template-columns:minmax(0,1fr)`,
  },
};

// The state flags (component-scope.md §3.6). An entry opts into one by name
// (`flags`), and it means the same on every type that takes it, so its doc is
// written once, here.
const STATE_FLAGS = {
  active: { type: "flag", doc: "The current item, such as the page the user is on." },
  checked: { type: "flag", doc: "Ticked." },
  closed: { type: "flag", doc: "Collapsed: it holds something that is not drawn, and need not be written." },
  open: { type: "flag", doc: "Expanded, so its children are drawn." },
  selected: { type: "flag", doc: "Chosen among its siblings." },
};

const SIZE = { enum: ["sm", "md", "lg", "xl"] };

// The hint an empty text field shows, on `input` and `search` alike.
const PLACEHOLDER = {
  type: "string",
  doc: "The hint drawn in the empty field.",
  unset: "an empty field",
};

// What the user has typed, on `input` and `search` alike. A filled field shows
// it in place of its hint, and is marked so that the two are drawn apart.
const FIELD_VALUE = {
  type: "string",
  doc: "What the user has typed, drawn in place of the hint.",
  unset: "nothing typed, so the hint shows",
};
const fieldText = (props) => props.value ?? props.placeholder ?? "";
const filledClass = (props) => (props.value === undefined ? "" : " input-filled");

const ICON_NAMES = "by any name (see [icon names](#icon-names))";

// Each copy of an x: subtree shows a different example value. Valid only
// beneath an x:, which the validator checks. A leaf taking it draws its label
// through ctx.vary(label, ctx.copy), which varies the label's numerals by copy
// and leaves its words as written (components/style.js).
const VARIES = {
  type: "flag",
  doc: "Inside an `x:`, each copy draws a different example value: numerals change from copy to copy, words stay as written.",
};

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
    doc: "One screen of the design, and the root its content sits in. Its children stack top to bottom. "
      + "A file may hold several, and a flow names each by its label.",
    // Optional, not required as §2 says: an unlabelled screen renders without
    // a title bar.
    label: "optional",
    labelDoc: "The screen's name, drawn as a title bar over it, or over the device when it has a `frame:`. "
      + "A flow's `step` names the screen by it. Unwritten, the screen has no title.",
    // Any number of children, not §2's exactly one: the renderer stacks them.
    children: true,
    props: {
      frame: {
        enum: ["desktop", "tablet", "phone", "watch"],
        doc: "Draws the screen as a device of this class, inside a bezel: the canvas is the device's width "
          + "and at least its height, and grows taller rather than clipping what is below.",
        unset: "a plain page with a title bar",
      },
      statusbar: {
        type: "flag",
        doc: "Draws a phone's clock, signal, wifi and battery strip across the top. Drawn only on a screen with a `frame:`.",
      },
    },
    example: `
      screen "Table" frame:tablet {
          image "Scene" h:400
          stattile "Score" value:232 anchor:top-left
      }`,
    childProps: {
      // Pins the child to one of nine canvas positions, over the in-flow
      // content (the depth order of component-scope.md §3.0).
      anchor: {
        enum: Object.keys(ANCHORS),
        doc: "Pins this child to one of nine places on the canvas, over the rest of the screen, "
          + "such as a game's score in a corner.",
        unset: "laid out with its siblings, top to bottom",
        // theme.css.js matches this style's opening to draw a pinned card as floating.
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
    doc: "Stacks its children top to bottom, each as wide as the column. Use `row` to lay them side by side.",
    label: "none",
    children: true,
    props: { ...STACK_PROPS, ...REGION_PROPS },
    childProps: HEIGHT_SHARE,
    render: (n, kids, ctx) =>
      `<div class="stack"${ctx.nameAttr(n.props)} style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  row: {
    role: "container",
    doc: "Lays its children out left to right, each as wide as its content, "
      + "except that an `input` or `search` takes the width the others leave. "
      + "Use `column` to stack them, and `columns` for a page's side-by-side regions.",
    label: "none",
    children: true,
    props: {
      ...STACK_PROPS,
      ...REGION_PROPS,
      // How a filled row narrows its buttons' padding is the stylesheet's
      // `.stack-fill > .btn` rule, not this entry's.
      fill: {
        type: "flag",
        doc: "Children divide the row evenly instead of taking their content's width, "
          + "as a bar of tabs or links does. Leave it off for a row of actions placed with `justify:`.",
      },
    },
    render: (n, kids, ctx) => {
      const widths = n.props.fill ? "stack-fill" : "stack-row";
      return `<div class="stack ${widths}"${ctx.nameAttr(n.props)} style="${ctx.containerStyle(n.props, "row")}">${kids}</div>`;
    },
  },

  columns: {
    role: "container",
    doc: "A page's skeleton: side-by-side regions holding different content, such as a sidebar "
      + "beside the main area. Each child is one column. Use `grid` when the children are alike and wrap.",
    label: "none",
    children: true,
    props: { ...STACK_PROPS, ...REGION_PROPS },
    example: `
      columns gap:16 {
          sidebar span:1 {
              tab "Orders" active
              tab "Settings"
          }
          column span:3 {
              heading "Orders"
              text "Nothing to ship today."
          }
      }`,
    childProps: {
      // flex-basis 0 makes flex-grow divide the whole row by ratio, so no
      // child needs to know the others' spans. The wrapper is a one-cell grid
      // so the child fills its column's full height as well as its width: a
      // placeholder beside a tall region becomes a tall panel.
      span: {
        type: "number",
        doc: "This child's share of the width, as a ratio to its siblings' spans: "
          + "`span:1` beside `span:2` is a third and two thirds.",
        default: 1,
        style: (span) =>
          `flex:${Number(span)} 1 0;min-width:0;display:grid;grid-template-columns:minmax(0,1fr)`,
      },
    },
    render: (n, kids, ctx) =>
      `<div class="columns"${ctx.nameAttr(n.props)} style="${ctx.containerStyle(n.props, "row")}">${kids}</div>`,
  },

  card: {
    role: "container",
    doc: "A bordered panel holding one thing's content, such as a product or a plan. "
      + "Its children stack top to bottom. Use `box` for a region that is no one thing.",
    label: "none",
    children: true,
    props: { ...STACK_PROPS, ...REGION_PROPS },
    render: (n, kids, ctx) =>
      `<div class="card"${ctx.nameAttr(n.props)} style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  // A full-width band of the page, set apart from the bands around it.
  section: {
    role: "container",
    doc: "A full-width band of the page, shaded apart from the bands around it, such as a shop's row of new products. "
      + "Its children stack top to bottom. Use `footer` for the band that ends the page.",
    label: "none",
    children: true,
    props: { ...STACK_PROPS, ...REGION_PROPS },
    render: (n, kids, ctx) =>
      `<div class="section"${ctx.nameAttr(n.props)} style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  // The page's closing band. A container rather than a composite because its
  // contents vary; what the type adds is that the band is the page's end.
  footer: {
    role: "container",
    doc: "The page's closing band, drawn dark, holding whatever the page ends with: links, a sign-up field, a logo. "
      + "Its children stack top to bottom.",
    label: "none",
    children: true,
    props: { ...STACK_PROPS, ...REGION_PROPS },
    render: (n, kids, ctx) =>
      `<div class="footer"${ctx.nameAttr(n.props)} style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  grid: {
    role: "container",
    doc: "Lays out children that are alike, such as product cards, filling each line left to right and wrapping. "
      + "Use `columns` when each column holds something different.",
    label: "none",
    children: true,
    props: {
      ...STACK_PROPS,
      ...REGION_PROPS,
      // Unwritten, one column: a grid without `cols:` has said nothing about
      // how many fit across.
      cols: { type: "number", doc: "How many children fit across.", default: 1 },
    },
    render: (n, kids, ctx) =>
      `<div class="grid"${ctx.nameAttr(n.props)} style="${ctx.gridStyle(n.props, Number(n.props.cols))}">${kids}</div>`,
  },

  box: {
    role: "container",
    doc: "A dashed region grouping what no other type names. Its children stack top to bottom.",
    label: "none",
    children: true,
    props: { ...STACK_PROPS, ...REGION_PROPS },
    render: (n, kids, ctx) =>
      `<div class="box"${ctx.nameAttr(n.props)} style="${ctx.containerStyle(n.props, "column")}">${kids}</div>`,
  },

  text: {
    role: "display",
    doc: "A run of body text, drawn as written. Use `heading` for a title over a region.",
    label: "optional",
    labelDoc: "The text. Unwritten, nothing is drawn.",
    children: false,
    props: {
      size: { ...SIZE, doc: "How large the text is drawn. Each fidelity stop sets what the sizes are.", default: "md" },
      varies: VARIES,
    },
    render: (n, kids, ctx) => {
      return `<span class="text size-${n.props.size}">${ctx.esc(labelOf(n, ctx) ?? "")}</span>`;
    },
  },

  button: {
    role: "control",
    doc: "An action the user takes, such as submitting a form. Use `link` for inline text that navigates, "
      + "and `tab` for an item of a navigation bar.",
    label: "optional",
    labelDoc: "The text on the button.",
    labelDefault: "Button",
    children: false,
    props: {
      variant: {
        enum: ["default", "primary"],
        doc: "`primary` marks the main action on a screen.",
        default: "default",
      },
    },
    render: (n, kids, ctx) => {
      const variant = n.props.variant === "primary" ? " btn-primary" : "";
      return `<button class="btn${variant}">${ctx.esc(n.label)}</button>`;
    },
  },

  input: {
    role: "control",
    doc: "A text field the user types into. Use `search` for a search field, and `field` to put a label over it.",
    // None, not the Control role's optional: the field shows its placeholder or value,
    // and a label would be parsed and dropped.
    label: "none",
    children: false,
    props: {
      placeholder: PLACEHOLDER,
      value: FIELD_VALUE,
      // underline: a label-over-line field, as in ecommerce/06's payment form.
      variant: {
        enum: ["default", "underline"],
        doc: "`underline` draws a line under the field instead of a box around it, as some forms do throughout.",
        default: "default",
      },
      ...REGION_PROPS,
    },
    render: (n, kids, ctx) => {
      const variant = n.props.variant === "underline" ? " input-underline" : "";
      return `<div class="input${variant}${filledClass(n.props)}"${ctx.nameAttr(n.props)}>${ctx.esc(fieldText(n.props))}</div>`;
    },
  },

  image: {
    role: "display",
    doc: "A picture's place, drawn as a grey box. Use `placeholder` for art still to be made, such as an illustration or a logo.",
    label: "optional",
    labelDoc: "What the picture shows, written in the box.",
    labelDefault: "image",
    children: false,
    props: {
      w: { type: "number", doc: "Width in px, never wider than the container.", unset: "fills the container" },
      h: { type: "number", doc: "Height in px.", default: 80 },
    },
    // Unwritten, `w:` fills the container, which is what a bare `image` in a
    // card or a column means. Written, it is still capped at the container's
    // width, so an image never spills out of its parent.
    render: (n, kids, ctx) => {
      const w = n.props.w != null ? `${Number(n.props.w)}px` : "100%";
      return `<div class="image" style="width:${w};max-width:100%;height:${Number(n.props.h)}px">${ctx.esc(n.label)}</div>`;
    },
  },

  heading: {
    role: "display",
    doc: "A title over a region of the screen, drawn bolder than `text` of the same size.",
    label: "required",
    labelDoc: "The title.",
    children: false,
    // Unwritten, lg: a heading outranks the text around it unless its author
    // says otherwise. Written, it shares text's scale, so a heading and a text
    // of one class are one size and differ in weight.
    props: { size: { ...SIZE, doc: "How large the title is drawn, on the same scale as `text`.", default: "lg" } },
    render: (n, kids, ctx) => {
      return `<span class="heading size-${n.props.size}">${ctx.esc(n.label)}</span>`;
    },
  },

  icon: {
    role: "display",
    doc: "A small glyph on its own. Where a type draws one beside its label, use its `icon:` prop instead.",
    // The icon's name, from an open set: never checked, since an unknown name
    // still tells a reader what goes there.
    label: "required",
    labelDoc: `Which icon, ${ICON_NAMES}.`,
    children: false,
    props: {},
    render: (n, kids, ctx) => ctx.icon(n.label),
  },

  placeholder: {
    role: "display",
    doc: "A block marking art still to be made, such as an illustration or a logo. Use `image` for a picture's place.",
    label: "optional",
    labelDoc: "What goes there, written in the block. Unwritten, the block is empty.",
    children: false,
    props: {},
    render: (n, kids, ctx) => `<div class="placeholder">${ctx.esc(n.label ?? "")}</div>`,
  },

  badge: {
    role: "display",
    doc: "A short label in a pill, such as a status, a count or a price. Use `chip` for one the user picks.",
    label: "required",
    labelDoc: "The pill's text.",
    children: false,
    props: { varies: VARIES },
    render: (n, kids, ctx) => `<span class="badge">${ctx.esc(labelOf(n, ctx))}</span>`,
  },

  avatar: {
    role: "display",
    doc: "A person's picture, drawn as a circle.",
    label: "none",
    children: false,
    props: {},
    render: () => `<span class="avatar"></span>`,
  },

  link: {
    role: "control",
    doc: "Inline text that navigates, drawn underlined. Use `button` for an action, and `tab` for an item of a navigation bar.",
    label: "required",
    labelDoc: "The link's text.",
    children: false,
    props: {},
    render: (n, kids, ctx) => `<span class="link">${ctx.esc(n.label)}</span>`,
  },

  // An item of a navbar, sidebar or bottomnav. How it sits in each (bare label,
  // icon beside, icon above) is the stylesheet's, by parent.
  tab: {
    role: "control",
    doc: "One item of a navigation bar, a `bottomnav` or a `sidebar`; mark the current one `active`. "
      + "Use `button` for an action rather than a place to go.",
    label: "required",
    labelDoc: "The item's text.",
    children: false,
    props: {
      icon: {
        type: "string",
        doc: `An icon drawn before the label, ${ICON_NAMES}.`,
        unset: "no icon",
      },
    },
    flags: ["active"],
    render: (n, kids, ctx) => {
      const active = n.props.active ? " tab-active" : "";
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      return `<span class="tab${active}">${icon}<span>${ctx.esc(n.label)}</span></span>`;
    },
  },

  search: {
    role: "control",
    doc: "A search field. Use `input` for any other text field.",
    // None, as for `input`: the field shows its placeholder or value.
    label: "none",
    children: false,
    props: {
      placeholder: PLACEHOLDER,
      value: FIELD_VALUE,
      icon: { type: "string", doc: `An icon at the field's end, ${ICON_NAMES}.`, unset: "no icon" },
      ...REGION_PROPS,
    },
    render: (n, kids, ctx) => {
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      return `<div class="input search${filledClass(n.props)}"${ctx.nameAttr(n.props)}><span>${ctx.esc(fieldText(n.props))}</span>${icon}</div>`;
    },
  },

  checkbox: {
    role: "control",
    doc: "A box the user ticks, with its label beside it.",
    label: "required",
    labelDoc: "The text beside the box.",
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
    doc: "A figure the screen reports, such as a count of open jobs: a label over a readout. "
      + "Use `progressbar` for a proportion drawn as a fill.",
    label: "required",
    labelDoc: "What the figure is.",
    children: false,
    props: {
      value: { type: "string", doc: "The readout, drawn as written and never plotted.", unset: "no readout" },
      icon: { type: "string", doc: `An icon drawn before the label, ${ICON_NAMES}.`, unset: "no icon" },
      // Unwritten lg, as for `heading`, since the readout is what the tile is for.
      size: { ...SIZE, doc: "How large the readout is drawn, on the same scale as `text`.", default: "lg" },
    },
    render: (n, kids, ctx) => {
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      const value = ctx.esc(n.props.value ?? "");
      return `<div class="stattile">${icon}<span class="stattile-label">${ctx.esc(n.label)}</span>`
        + `<span class="stattile-value size-${n.props.size}">${value}</span></div>`;
    },
  },

  navbar: {
    role: "composite",
    doc: "A site's top bar: its sections as `tab`s, with the current one `active`, between a logo and tools "
      + "such as a `search` or an `avatar`. Use `appbar` for a mobile screen's back bar.",
    label: "none",
    children: true,
    props: REGION_PROPS,
    render: (n, kids, ctx) => `<div class="navbar"${ctx.nameAttr(n.props)}>${kids}</div>`,
  },

  // A full-width strip: its label is the message, its children follow it
  // (pet-sitting's "Join!" button).
  banner: {
    role: "composite",
    doc: "A full-width strip carrying a message, such as a promotion or a notice. "
      + "Its children, such as a button, follow the message.",
    label: "required",
    labelDoc: "The message.",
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
    doc: "One collapsible group, such as one filter in a filter panel. Its children are its content, drawn only when it is `open`.",
    label: "required",
    labelDoc: "The group's title.",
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
    doc: "A small option the user picks, such as a filter or a tag; mark the chosen ones `selected`. "
      + "Use `badge` for a label the user does not pick.",
    label: "required",
    labelDoc: "The option's text.",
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
    doc: "A label over the one control or value it names, such as an `input`. With no child it is an empty labelled slot.",
    label: "required",
    labelDoc: "What the field is, such as Card number.",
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
    doc: "Feedback that appears and goes by itself, such as points awarded in a game: one event, one `text` per line. "
      + "Written directly in a `screen`, it floats at the canvas's right edge over everything else; "
      + "written inside another type, it is drawn there, beside what raised it.",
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
    doc: "A playing card, face up: a rank and a suit. Use `card` for a panel of content.",
    label: "required",
    labelDoc: "The rank, such as K or 10.",
    children: false,
    props: {
      icon: {
        type: "string",
        doc: "The suit, by icon name: `heart`, `diamond`, `club` or `spade`.",
        unset: "no suit",
      },
    },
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
    doc: "A mobile screen's top bar: a back arrow and the title, centred. Use `navbar` for a site's top bar.",
    label: "required",
    labelDoc: "The title.",
    children: false,
    props: {},
    render: (n, kids, ctx) =>
      `<div class="appbar">${ctx.icon("back")}<span class="appbar-title">${ctx.esc(n.label)}</span><span></span></div>`,
  },

  // Pinned to the bottom of the screen because it is a bottomnav, so it takes
  // no anchor: (the stylesheet pushes it down a framed screen's canvas).
  bottomnav: {
    role: "composite",
    doc: "A mobile app's tab bar along the bottom of the screen: its `tab`s share the width, each icon over its label.",
    label: "none",
    children: ["tab"],
    props: {},
    render: (n, kids) => `<div class="bottomnav">${kids}</div>`,
  },

  // Stars, value and caption, and nothing else (component-scope.md §3.2). Out
  // of 5; an unwritten value is unrated.
  rating: {
    role: "display",
    doc: "A score out of 5, drawn as five stars filled to it.",
    label: "optional",
    labelDoc: "A caption beside the stars, such as a count of reviews. Unwritten, no caption.",
    children: false,
    props: {
      value: { type: "number", doc: "The score, out of 5.", unset: "unrated: no star filled, or \"no rating\" when `compact`" },
      compact: { type: "flag", doc: "One star and the score as numerals, such as 4.9/5, instead of five stars." },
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
    doc: "An app's side rail: its `tab`s, with the current one `active`, a `text` naming each group and `divider`s between them.",
    label: "none",
    children: true,
    props: REGION_PROPS,
    childProps: HEIGHT_SHARE,
    render: (n, kids, ctx) => `<div class="sidebar"${ctx.nameAttr(n.props)}>${kids}</div>`,
  },

  divider: {
    role: "display",
    doc: "A thin line across its container, separating what is above it from what is below.",
    label: "none",
    children: false,
    props: {},
    render: () => `<hr class="divider">`,
  },

  // A closed dropdown: the label is the current choice.
  select: {
    role: "control",
    doc: "A closed dropdown showing its current choice. Use `chip`s when every option is shown.",
    label: "required",
    labelDoc: "The current choice.",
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
    doc: "One row of a list, such as a message or a job post: its title, and its children under the title. "
      + "A `button`, `link` or `select` among them sits at the row's end.",
    label: "required",
    labelDoc: "The row's title.",
    children: true,
    props: { icon: { type: "string", doc: `An icon leading the row, ${ICON_NAMES}.`, unset: "no icon" } },
    render: (n, kids, ctx) => {
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      return `<div class="listitem">${icon}<span class="listitem-title">${ctx.esc(n.label)}</span>${kids}</div>`;
    },
  },

  tree: {
    role: "composite",
    doc: "Items nested to any depth, such as the folders of a file sidebar or an app's outline. "
      + "Use `listitem`s for a flat list, and `accordion`s for sections that fold.",
    label: "none",
    children: ["treeitem"],
    props: {},
    example: `
      tree {
          treeitem "Records" open {
              treeitem "September" open {
                  treeitem "Rent" active
              }
              treeitem "October" closed
          }
          treeitem "Guidelines"
      }`,
    render: (n, kids) => `<div class="tree">${kids}</div>`,
  },

  // The arrow says an item holds something, so an item with children has one
  // however it is written, and `closed` gives one to an item whose children
  // are not. The label has an element of its own because a flow finds an item
  // by an element's whole text, and an open item's holds its children's too.
  treeitem: {
    role: "composite",
    doc: "One item of a `tree`. Its children are the items inside it, drawn only when it is `open`. "
      + "An item that holds something has an arrow by its label: mark it `closed` to draw the arrow without writing what is inside.",
    label: "required",
    labelDoc: "The item's name.",
    children: ["treeitem"],
    props: { icon: { type: "string", doc: `An icon before the label, ${ICON_NAMES}.`, unset: "no icon" } },
    flags: ["open", "closed", "active"],
    render: (n, kids, ctx) => {
      const { open, closed, active } = n.props;
      const holds = open || closed || n.children.length > 0;
      const arrow = holds ? `<span class="chevron"></span>` : "";
      const icon = n.props.icon ? ctx.icon(n.props.icon) : "";
      const inside = open ? `<div class="treeitem-children">${kids}</div>` : "";
      return `<div class="treeitem${open ? " treeitem-open" : ""}"><div class="treeitem-row${active ? " treeitem-active" : ""}">`
        + `${arrow}${icon}<span class="treeitem-label">${ctx.esc(n.label)}</span></div>${inside}</div>`;
    },
  },

  // Rows of cells aligned into columns, the first row drawn as the header
  // (component-scope.md §3.4). The column count is the first row's cells, so
  // every row lays its cells on the same tracks.
  table: {
    role: "composite",
    doc: "Rows of cells aligned into columns. Each child is a `row` whose children are its cells, "
      + "and the first row is drawn as the header.",
    label: "none",
    children: ["row"],
    props: {},
    example: `
      table {
          row {
              text "Applicant"
              text "Status"
          }
          row x:3 {
              text "Applicant 1" varies
              badge "Pending"
          }
      }`,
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
    doc: "One proportion of one thing, out of 100, such as how complete a profile is: "
      + "a bar or ring filled to it, with its percentage. Use `chart` for parts of a whole.",
    label: "optional",
    labelDoc: "The caption. Unwritten, no caption.",
    children: false,
    props: {
      value: { type: "number", doc: "The percentage filled.", unset: "empty, with no percentage" },
      kind: {
        enum: ["bar", "ring"],
        doc: "The shape: a bar, or a ring with the caption and percentage inside it.",
        default: "bar",
      },
      legend: {
        type: "string",
        doc: "Names for the unfilled track and the filled part, in that order, separated by a comma: "
          + "`legend:\"In Progress, Completed\"`.",
        unset: "no legend",
      },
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
    doc: "A chart's place, drawn as a schematic shape that is never plotted: what is written is its text. "
      + "Use `progressbar` for one proportion.",
    label: "optional",
    labelDoc: "A `donut`'s readout, drawn in its centre, such as a total. Other kinds draw no label.",
    children: false,
    props: {
      kind: {
        enum: ["bar", "line", "donut", "spark"],
        doc: "The shape. A `spark` is a small line with no axis, for inside a tile.",
        default: "bar",
      },
      legend: {
        type: "string",
        doc: "The series' names, separated by commas, each keyed to its shade.",
        unset: "one series, no legend",
      },
      axis: {
        type: "string",
        doc: "Labels along a `bar` or `line` chart's axis, separated by commas. "
          + "There is one bar group or point per label.",
        unset: "five unlabelled places",
      },
      callout: {
        type: "string",
        doc: "Text over the middle bar group or point of a `bar` or `line` chart, such as its value.",
        unset: "no callout",
      },
    },
    render: (n, kids, ctx) => {
      const series = listOf(n.props.legend);
      return `<div class="chart">${legendOf(series, ctx)}${CHART_SHAPES[n.props.kind](n, Math.max(series.length, 1), ctx)}</div>`;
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

const shadeOf = (i, ctx) => ctx.seriesShade(i);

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

// The prop sets several entries share, by the name the reference prints them
// under. docs-gen finds a set in an entry by identity, so an entry that spreads
// a set and then overrides one of its props no longer counts as taking it.
const sharedProps = { "Stacking props": STACK_PROPS, "Region name": REGION_PROPS };

module.exports = { registry, STATE_FLAGS, sharedProps };
