// Shared style helpers for the per-type emitters, and the one home for every
// stylesheet value that code outside the stylesheet depends on.
//
// Two kinds of number live here. CSS values are interpolated into the renderer's
// STYLESHEET from these constants, so the stylesheet and anything computing
// geometry from it cannot disagree. Line heights are not CSS values: the
// stylesheet never sets `line-height`, so each entry in LINE_H is what the
// browser's `normal` produces for system-ui at that font size. They were
// measured in Edge on Windows (Segoe UI); a platform whose system-ui font has
// other metrics produces other heights.

// --- Type --------------------------------------------------------------------

const SIZE_TO_FONT = { sm: 12, md: 14, lg: 18, xl: 24 }; // px, by `size:` class
const TITLE_FONT = 13;   // .screen-title
const CONTROL_FONT = 14; // .btn, .input

// Measured line height (px) by font size (px). Covers every font size above.
const LINE_H = { 12: 16, 13: 17, 14: 19, 18: 24, 24: 32 };

// --- Box metrics -------------------------------------------------------------

const SCREEN_W = 375;    // includes the border: box-sizing is border-box
const SCREEN_BORDER = 1;
const SCREEN_PAD = 16;    // .screen-body
const TITLE_PAD_Y = 8;    // .screen-title, vertical
const TITLE_RULE = 1;     // .screen-title bottom border
const BOX_PAD = 12;
const BOX_BORDER = 1;
const CONTROL_PAD_Y = 8;  // .btn and .input share it, which is what makes them one height
const CONTROL_BORDER = 1;
const PADDED = 16;        // the `padded` flag on a container

// Heights the browser arrives at from the values above.
const TITLE_H = TITLE_PAD_Y * 2 + LINE_H[TITLE_FONT] + TITLE_RULE;
const CONTROL_H = CONTROL_PAD_Y * 2 + CONTROL_BORDER * 2 + LINE_H[CONTROL_FONT];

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
function stackDeclarations(props) {
  const styles = [];
  if (props.gap != null) styles.push(`gap:${Number(props.gap)}px`);
  if (props.padded) styles.push(`padding:${PADDED}px`);
  if (props.pad != null) styles.push(`padding:${Number(props.pad)}px`);
  if (props.align) styles.push(`align-items:${props.align}`);
  if (props.justify) styles.push(`justify-content:${props.justify}`);
  return styles;
}

// An icon by name. Every name draws as one neutral glyph for now, the name kept
// in `title`; glyphs for known names are added as the acceptance screens are
// checked against their references.
function icon(name) {
  return `<span class="icon" title="${esc(name)}"></span>`;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}

module.exports = {
  SIZE_TO_FONT, TITLE_FONT, CONTROL_FONT, LINE_H,
  SCREEN_W, SCREEN_BORDER, SCREEN_PAD, TITLE_PAD_Y, TITLE_RULE, BOX_PAD, BOX_BORDER,
  CONTROL_PAD_Y, CONTROL_BORDER, PADDED,
  TITLE_H, CONTROL_H,
  containerStyle, gridStyle, icon, esc,
};
