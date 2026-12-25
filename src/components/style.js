// Shared style helpers for the registry's entries, and the stylesheet values
// they share with the renderer's stylesheets, which interpolate them.

// --- Type --------------------------------------------------------------------

const SIZE_TO_FONT = { sm: 12, md: 14, lg: 18, xl: 24 }; // px, by `size:` class
const TITLE_FONT = 13;   // .screen-title
const CONTROL_FONT = 14; // .btn, .input

// --- Colour ------------------------------------------------------------------

// One grey per series of a chart, the first the lightest, as the corpus's
// dashboards draw "this year" against "last year". A progressbar's track and
// fill are the first two, so a legend's keys match either shape. The markup
// names a shade only as a CSS variable, `seriesShade(i)`, and the stylesheet
// defines the variables, so a fidelity stop can redraw them.
const SERIES_SHADES = ["#cacaca", "#848484", "#b0b0b0", "#525252"];
const seriesShade = (i) => `var(--series-${(i % SERIES_SHADES.length) + 1})`;

// --- Box metrics -------------------------------------------------------------

// Canvas per `frame:` device class (component-scope.md §3.0). The height is a
// starting canvas, not a clip: a framed screen grows with its content.
const FRAMES = {
  desktop: { w: 1440, h: 900 },
  tablet: { w: 1024, h: 768 },
  phone: { w: 375, h: 812 },
  watch: { w: 184, h: 224 },
};

const SCREEN_W = 375;    // unframed; includes the border: box-sizing is border-box
const SCREEN_BORDER = 1;
const SCREEN_PAD = 16;    // .screen-body
const TITLE_PAD_Y = 8;    // .screen-title, vertical
const TITLE_RULE = 1;     // .screen-title bottom border
const BOX_PAD = 12;
const BOX_BORDER = 1;
const CONTROL_PAD_Y = 8;  // .btn and .input share it, which is what makes them one height
const CONTROL_BORDER = 1;
const PADDED = 16;        // the `padded` flag on a container, as --padded at lofi and wire

// --- Helpers -----------------------------------------------------------------

// The inline styles of a stacking container: a flex line in `direction`.
function containerStyle(props, direction) {
  return [`display:flex`, `flex-direction:${direction}`, ...stackDeclarations(props)].join(";");
}

// The same stacking props laid out on a grid of `cols` equal columns.
// minmax(0, 1fr) rather than 1fr, so a long label cannot widen its column.
function gridStyle(props, cols) {
  return [
    `display:grid`, `grid-template-columns:repeat(${cols},minmax(0,1fr))`,
    ...stackDeclarations(props),
  ].join(";");
}

// The stacking props (gap:, padded, pad:, align:, justify:) as declarations.
// `padded` names a variable, because how much padding the flag stands for is a
// stop's to draw; a written gap: or pad: is the author's, so it stays a number.
function stackDeclarations(props) {
  const styles = [];
  if (props.gap != null) styles.push(`gap:${Number(props.gap)}px`);
  if (props.padded) styles.push(`padding:var(--padded)`);
  if (props.pad != null) styles.push(`padding:${Number(props.pad)}px`);
  if (props.align) styles.push(`align-items:${props.align}`);
  if (props.justify) styles.push(`justify-content:${props.justify}`);
  return styles;
}

// An icon by name, the name kept in `title`. A known name draws its glyph; any
// other draws one neutral glyph. Known names are added as the acceptance
// screens are checked against their references. The folder is drawn as an
// outline because its Unicode character is a colour emoji on many systems.
const GLYPHS = {
  heart: "&#9829;", diamond: "&#9830;", club: "&#9827;", spade: "&#9824;",
  more: "&#8942;",
  folder: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">`
    + `<path d="M1.5 13V3h4.5l1.5 2h7v8z"/></svg>`,
};

function icon(name) {
  const glyph = GLYPHS[name];
  return glyph
    ? `<span class="icon icon-glyph" title="${esc(name)}">${glyph}</span>`
    : `<span class="icon" title="${esc(name)}"></span>`;
}

// A `varies` label as copy `copy` of an x: draws it (component-scope.md §3.5).
// Each numeral is scaled by the copy's factor and keeps its decimal places, so
// "$15" reads $15, $21, $12, $18... across nine copies, as a designer varies
// prices by hand. Words are drawn as written: varying one would invent
// content. Copy 0 is the example itself.
const VARY_FACTORS = [1, 1.4, 0.8, 1.2, 0.7, 1.1, 0.9, 1.3, 0.6];

function vary(label, copy) {
  if (label == null) return label;
  const factor = VARY_FACTORS[copy % VARY_FACTORS.length];
  return label.replace(/\d+(\.\d+)?/g, (num, frac) => {
    const places = frac ? frac.length - 1 : 0;
    return (Number(num) * factor).toFixed(places);
  });
}

// A single value drawn as a partial fill, as the percentage of `max` that is
// filled, held to 0..100. The one routine `rating` and `progressbar` share
// (component-scope.md §3.2): a star row and a ring differ in shape, not in
// what part of them is filled.
function fillPercent(value, max) {
  return Math.min(100, Math.max(0, (Number(value) / max) * 100));
}

// A region's `name:` as an attribute, or nothing when it has none.
const nameAttr = (props) => (props.name === undefined ? "" : ` data-name="${esc(props.name)}"`);

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}

module.exports = {
  SIZE_TO_FONT, TITLE_FONT, CONTROL_FONT, SERIES_SHADES,
  FRAMES, SCREEN_W, SCREEN_BORDER, SCREEN_PAD, TITLE_PAD_Y, TITLE_RULE, BOX_PAD, BOX_BORDER,
  CONTROL_PAD_Y, CONTROL_BORDER, PADDED, GLYPHS,
  containerStyle, gridStyle, icon, vary, fillPercent, seriesShade, esc, nameAttr,
};
