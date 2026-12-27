// The stylesheet of each fidelity stop: the wireframe "look" (grey boxes, dashed
// borders) that the renderer puts in its one <style> block. A flow page adds its
// own rules after these (flow/page.js).

const style = require("./style");
const {
  TITLE_FONT, CONTROL_FONT,
  SCREEN_W, SCREEN_BORDER, SCREEN_PAD, TITLE_PAD_Y, TITLE_RULE, BOX_PAD, BOX_BORDER,
  CONTROL_PAD_Y, CONTROL_BORDER,
} = style;

// A drawing used as a CSS image, which reaches a box without touching its markup.
const cssImage = (viewBox, body) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`)}")`;
const PHOTO = cssImage("0 0 32 24", `<path fill="none" stroke="#000" stroke-width="2" stroke-linejoin="round" d="M2 2h28v20H2zM2 19l8-8 6 6 5-5 9 8"/><circle cx="22" cy="7.5" r="2"/>`);
const PERSON = cssImage("0 0 32 32", `<g fill="#7f8a9e"><circle cx="16" cy="12.5" r="5.5"/><path d="M5 32c0-8 4.5-12 11-12s11 4 11 12z"/></g>`);
const TICK = cssImage("0 0 14 14", `<path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 7.5l2.7 2.7L11 4.5"/>`);
const WINDOW_BUTTONS = cssImage("0 0 42 10", `<g fill="#8a93a3"><circle cx="5" cy="5" r="5"/><circle cx="21" cy="5" r="5"/><circle cx="37" cy="5" r="5"/></g>`);

const LOFI = `
  * { box-sizing: border-box; font-family: system-ui, sans-serif; }
  :root { ${style.SERIES_SHADES.map((c, i) => `--series-${i + 1}: ${c};`).join(" ")} --accent: #3355dd;
          --padded: ${style.PADDED}px; --page: #f0f0f0; }
  body { margin: 0; padding: 32px; background: var(--page); }
  ${Object.entries(style.SIZE_TO_FONT).map(([k, px]) => `.size-${k} { font-size: ${px}px; }`).join(" ")}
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
  /* In any other row, a text field takes the width its siblings leave: at its
     text's width, a short one such as "Find" looks like a button. */
  .stack-row > .input { flex: 1 1 auto; }
  .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  .input { padding: ${CONTROL_PAD_Y}px 10px; border: ${CONTROL_BORDER}px solid #bbb; border-radius: 4px;
           color: #999; background: #fff; font-size: ${CONTROL_FONT}px; }
  .input-filled { color: #222; }
  .image { display: flex; align-items: center; justify-content: center;
           background: #ddd; color: #888; font-size: 12px; border-radius: 4px; }
  .heading { font-weight: 600; color: #222; }
  /* The placeholder: a solid circle, whether or not the name has a picture. */
  .icon { display: inline-block; flex: none; width: 16px; height: 16px;
          border-radius: 50%; background: #999; }
  .icon-picture > svg { display: none; }
  .icon-glyph { width: auto; height: auto; border-radius: 0; background: none; font-size: 20px; line-height: 1; color: #222; }
  .icon-glyph > svg { display: block; }
  /* Suit red is content, not an accent (component-scope.md §5). */
  .icon-glyph[title="heart"], .icon-glyph[title="diamond"] { color: #c62828; }
  .placeholder { display: flex; align-items: center; justify-content: center;
                 min-height: 48px; min-width: 64px; padding: 8px; border: 1px dashed #aaa;
                 border-radius: 4px; color: #888; font-size: 12px;
                 background: repeating-linear-gradient(45deg, #f4f4f4 0 6px, #e9e9e9 6px 12px); }
  /* fit-content: a pill keeps its own width in a column that would stretch it. */
  .badge { width: fit-content; padding: 2px 8px; border-radius: 999px; background: #e4e4e4;
           color: #444; font-size: 12px; white-space: nowrap; }
  .avatar { flex: none; width: 32px; height: 32px; border-radius: 50%; background: #ccc; }
  .link { width: fit-content; color: var(--accent); text-decoration: underline;
          font-size: ${CONTROL_FONT}px; white-space: nowrap; }
  .tab { display: inline-flex; align-items: center; gap: 6px; min-width: 0;
         font-size: ${CONTROL_FONT}px; color: #666; white-space: nowrap; }
  .tab-active { color: #111; font-weight: 600; text-decoration: underline; }
  .search { display: flex; align-items: center; justify-content: space-between; gap: 8px;
            border-color: #333; }
  .checkbox { display: inline-flex; align-items: center; gap: 8px;
              font-size: ${CONTROL_FONT}px; color: #333; }
  .check { flex: none; width: 14px; height: 14px; border: 1px solid #888; border-radius: 3px; }
  .check-on { background: #555; border-color: #555; }
  .stattile { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: ${BOX_PAD}px;
              border: 1px solid #ddd; border-radius: 6px; }
  .stattile-label { font-size: 12px; color: #777; }
  .stattile-value { font-weight: 600; color: #222; }
  /* The logo and the tabs after it hold the left; whatever follows the tabs
     sits at the right. With no tabs, everything after the logo does. */
  .navbar { display: flex; align-items: center; gap: 16px; padding: 8px 16px;
            border-bottom: 1px solid #ddd; }
  .navbar > .tab + :not(.tab) { margin-left: auto; }
  .navbar:not(:has(> .tab)) > :first-child { margin-right: auto; }
  .banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
            gap: 12px; padding: 8px 16px; background: #e8e8e8; color: #444; font-size: 12px; }

  /* A framed screen: a device canvas named by a caption above its bezel. The
     bezel is a box-shadow so it adds nothing to the canvas width. The canvas
     has no padding of its own, since its bars run edge to edge and its content
     pads itself; it is a flex column so a bottomnav can sink to its foot. */
  .frame { margin: 0 auto; width: fit-content; }
  .frame-name { margin: 0 0 20px; font-size: ${TITLE_FONT}px; font-weight: 600; color: #666; }
  .frame > .screen { margin: 0; display: flex; flex-direction: column; }
  .frame .screen-body { flex: 1; display: flex; flex-direction: column; padding: 0;
                        position: relative; }
  .frame-phone, .frame-watch, .frame-tablet { border: none; box-shadow: 0 0 0 8px #333; }
  .frame-phone { border-radius: 32px; }
  .frame-watch { border-radius: 20px; }
  /* A watch has no bars, and its display is rounded, so its canvas is the one
     that pads its content: what is written flush against it clears the
     corners, as the corpus's watch screens draw it. */
  .frame-watch > .screen-body { padding: 8px; }
  .frame-tablet { border-radius: 20px; box-shadow: 0 0 0 12px #333; }
  .frame-desktop { border-top: 24px solid #ddd; border-radius: 6px; }
  .statusbar { display: flex; justify-content: space-between; align-items: center;
               padding: 8px 24px 4px; font-size: 12px; font-weight: 600; color: #333; }
  .statusbar-icons { display: flex; gap: 4px; }
  .statusbar .icon { width: 10px; height: 10px; }
  .appbar { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
            padding: 12px 16px; }
  .appbar-title { font-size: ${style.SIZE_TO_FONT.xl}px; font-weight: 700; color: #222; }
  .bottomnav { display: flex; margin-top: auto; padding: 8px 0; border-top: 1px solid #eee; }
  .bottomnav > .tab { flex: 1; flex-direction: column; gap: 4px; font-size: 12px; }
  .bottomnav > .tab-active { text-decoration: none; }
  .input-underline { border: none; border-bottom: ${CONTROL_BORDER}px solid #888; border-radius: 0;
                     background: transparent; padding-left: 0; padding-right: 0; }
  .section { background: #f0f0f0; }
  /* The footer is the page's dark closing band; what sits in it turns light. */
  .footer { background: #555; color: #eee; }
  .footer .text, .footer .heading, .footer .link { color: #eee; }
  .footer .link { text-decoration: none; }
  .footer .input-underline { color: #ddd; border-bottom-color: #ddd; }
  .footer .btn { background: transparent; border-color: #eee; color: #eee; }
  .chip { width: fit-content; padding: 6px 20px; border: 1px solid #333; border-radius: 6px;
          font-size: ${CONTROL_FONT}px; color: #333; white-space: nowrap; }
  .chip-selected { background: #ddd; }
  /* Stacked groups share their borders. The chevron points down when closed
     and up when open. */
  .accordion { border: 1px solid #333; font-size: ${CONTROL_FONT}px; color: #333; }
  .accordion + .accordion { border-top: none; }
  .accordion-head { display: flex; justify-content: space-between; align-items: center;
                    padding: 8px 12px; }
  .chevron { width: 7px; height: 7px; border-right: 2px solid #333; border-bottom: 2px solid #333;
             transform: rotate(45deg); margin-bottom: 3px; }
  .accordion-open .chevron { transform: rotate(-135deg); margin: 3px 0 0; }
  .accordion-body { display: flex; flex-direction: column; gap: 6px; padding: 0 12px 10px; }
  .field { display: flex; flex-direction: column; gap: 6px; padding: 8px 12px;
           background: #f3f3f3; font-size: ${CONTROL_FONT}px; color: #333; }
  .field-label { color: #555; }
  /* Depth (component-scope.md §3.0): in-flow content, then anchored children
     (z-index 1, set by the anchor: grant), then this layer of toasts. */
  .overlay { position: absolute; z-index: 2; right: 24px; top: 50%; transform: translateY(-50%);
             display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
  .toast { display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; background: #fff;
           border: 1px solid #ccc; box-shadow: 0 2px 6px rgba(0,0,0,.15); }
  /* A playing card keeps a card's 5:7 proportion. */
  .playingcard { display: flex; flex-direction: column; gap: 8px; flex: none;
                 width: 100px; height: 140px; padding: 10px 12px; background: #ddd;
                 border: 1px solid #bbb; border-radius: 4px; }
  .playingcard-rank { font-size: ${style.SIZE_TO_FONT.xl}px; color: #222; }
  .playingcard-selected { border: 3px solid var(--accent); }
  .rating { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #555; }
  .rating-compact { flex-direction: column; align-items: center; gap: 2px; }
  .rating-caption { color: #888; }
  /* Five outline stars with a filled copy over them, clipped to the value. */
  .stars { position: relative; display: inline-block; white-space: nowrap; color: #999; }
  .stars-fill { position: absolute; left: 0; top: 0; overflow: hidden; color: #555; }
  .sidebar { display: flex; flex-direction: column; gap: 4px; height: 100%; padding: 16px 12px;
             border-right: 1px solid #eee; }
  .sidebar > .text { margin-top: 8px; color: #999; }
  /* A side rail runs to the foot of a framed screen, as a bottomnav sinks to
     it: the columns holding it take the height the bars above leave. So do a
     framed screen's only columns, which are its panes; where there are several,
     each is a band of a page and ends with its content. */
  .frame .screen-body > .columns:has(> * > .sidebar),
  .frame .screen-body > .columns:not(.columns ~ *, :has(~ .columns)) { flex: 1; }
  .sidebar > .tab { gap: 10px; padding: 10px 12px; border-radius: 6px; }
  .sidebar > .tab-active { background: var(--series-2); color: #fff; text-decoration: none; }
  .sidebar > .tab-active .icon { color: #fff; }
  .sidebar > .tab-active .icon:not(.icon-glyph) { background: #fff; }
  .divider { width: 100%; margin: 8px 0; border: none; border-top: 1px solid #ddd; }
  .select { display: inline-flex; align-items: center; gap: 8px; width: fit-content; padding: 4px 10px;
            border: 1px solid #bbb; border-radius: 6px; font-size: 12px; color: #444; white-space: nowrap; }
  /* Everything stacks at the leading edge except a control, which spans the
     item's rows at its trailing edge. Span 9 rather than 1 / -1, which reaches
     only explicit rows; the empty rows it adds are zero high with no row gap. */
  .listitem { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 12px;
              align-items: center; padding: 10px 12px; background: #f3f3f3; border-radius: 4px; }
  .listitem > * { grid-column: 1; justify-self: start; }
  .listitem > .btn, .listitem > .link, .listitem > .select { grid-column: 2; grid-row: 1 / span 9; }
  .listitem-title { margin: 4px 0 2px; font-size: ${CONTROL_FONT}px; font-weight: 600; color: #222; }
  /* The chevron sits in the row's left padding, which every row has, so the
     labels of one level align whether or not an item has an arrow. It points
     right when closed and down when open. */
  .tree { display: flex; flex-direction: column; min-width: 0; font-size: ${CONTROL_FONT}px; color: #333; }
  .treeitem { min-width: 0; }
  .treeitem-row { position: relative; display: flex; align-items: center; gap: 8px;
                  padding: 5px 8px 5px 24px; border-radius: 4px; }
  .treeitem-row > .chevron { position: absolute; left: 7px; top: 50%; margin: -4px 0 0;
                             transform: rotate(-45deg); }
  .treeitem-open > .treeitem-row > .chevron { margin-top: -6px; transform: rotate(45deg); }
  .treeitem-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .treeitem-children { padding-left: 16px; }
  .treeitem-active { background: #ddd; color: #111; font-weight: 600; }
  /* Each row is a subgrid of the table's tracks, so cells align into columns
     and a row stays one box for its rule and the header's fill. !important
     because a row's own render sets display:flex inline. */
  .table { display: grid; font-size: 13px; }
  .table > .stack { display: grid !important; grid-column: 1 / -1; grid-template-columns: subgrid;
                    column-gap: 16px; align-items: center; padding: 10px 12px;
                    border-bottom: 1px solid #eee; }
  .table > .stack > * { justify-self: start; }
  .table > .stack:first-child { background: #f3f3f3; border-bottom: none; }
  .table > .stack:first-child .text { color: #666; }
  .progress-caption { font-size: 12px; color: #888; }
  .progress-value { font-weight: 600; color: #222; }
  .progress-bar { display: flex; flex-direction: column; gap: 6px; }
  .progress-head { display: flex; justify-content: space-between; }
  .progress { display: flex; flex-direction: column; align-items: center; gap: 12px; }
  .progress > .progress-bar { align-self: stretch; }
  .progress-track { height: 8px; border-radius: 4px; background: var(--series-1); overflow: hidden; }
  .progress-fill { height: 100%; background: var(--series-2); }
  /* The ring is a conic fill under a white hub that holds the readout. */
  .progress-ring { position: relative; align-self: center; display: grid; place-items: center;
                   width: 160px; height: 160px; border-radius: 50%;
                   background: conic-gradient(var(--series-2) var(--fill), var(--series-1) 0); }
  .progress-hub { display: flex; flex-direction: column; align-items: center; justify-content: center;
                  gap: 2px; width: 124px; height: 124px; border-radius: 50%; background: #fff; }
  .progress-ring .progress-value { font-size: ${style.SIZE_TO_FONT.xl}px; }
  .chart { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .chart-legend { display: flex; gap: 16px; font-size: 12px; color: #666; }
  .chart-legend > span { display: inline-flex; align-items: center; gap: 6px; }
  .chart-key { width: 8px; height: 8px; border-radius: 50%; }
  .chart-plot { position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr);
                justify-items: center; height: 180px;
                padding-top: 40px; border-bottom: 1px solid #ddd;
                background: repeating-linear-gradient(to top, #eee 0 1px, transparent 1px 36px); }
  .chart-group { position: relative; display: flex; align-items: flex-end; gap: 4px; }
  .chart-bar { width: 16px; border-radius: 3px 3px 0 0; }
  .chart-plot svg { position: absolute; inset: 40px 0 0; width: 100%; height: calc(100% - 40px);
                    overflow: visible; }
  .chart polyline { fill: none; stroke-width: 2; vector-effect: non-scaling-stroke; }
  .chart-callout { position: absolute; left: 50%; transform: translateX(-50%); padding: 4px 10px;
                   border-radius: 6px; background: var(--series-2); color: #fff; font-size: 12px;
                   white-space: nowrap; }
  .chart-axis { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr);
                text-align: center; font-size: 12px; color: #888; }
  .chart-donut-ring { align-self: center; display: grid; place-items: center; width: 160px;
                      height: 160px; border-radius: 50%; }
  .chart-donut-hub { display: grid; place-items: center; width: 110px; height: 110px;
                     border-radius: 50%; background: #fff; }
  .chart-readout { font-weight: 600; color: #222; text-align: center; }
  .chart-spark-line { width: 100%; height: 40px; overflow: visible; }
`;

// wire is lofi repainted: it overrides colour and text decoration and nothing
// else, so every box keeps lofi's size. (A flow page draws its screens smaller
// at wire, which is its own stylesheet's doing: src/flow/page.js.) A label becomes a bar by turning its text
// transparent and striking it through with a stroke thicker than the letters:
// the bar is as wide as the label and sits on its line, and a decoration
// reaches text written straight into a box, which a background could not.
// !important, because lofi's own colours and underlines are more specific.
// A glyph (a suit, a star) is a symbol rather than a label, so it is drawn as
// at lofi, as the anchor keeps its icons. A decoration passes down to every
// descendant and would strike the glyph too, so no element holding a glyph is
// struck: each entry wraps the label beside its glyph in a span of its own,
// which is struck instead. The bar is a shade darker than lofi's grey fills, so
// a label on a playing card or an image box still shows. Only a screen's text
// becomes bars, its frame's name included: a flow page draws its own text
// around its screens (src/flow/page.js), and that stays legible, as the
// anchor's node names do.
const WIRE = LOFI + `
  :root { --bar: #c4c4c4; }
  :is(.frame, .screen, .frame *, .screen *):not(.icon-glyph, .icon-glyph *, .stars, .stars *) { color: transparent !important; }
  :is(.frame, .screen, .frame *, .screen *):not(.icon-glyph, .icon-glyph *, .stars, .stars *, :has(.icon-glyph, .stars)) {
    text-decoration: line-through var(--bar) 0.65em !important;
    text-decoration-skip-ink: none !important; }
`;

// mid is lofi redrawn after its anchor, modern-wireframe-design: a slate accent
// and series, white raised cards on a pale canvas, rounder corners, more room,
// a wider type scale, and pictures where lofi draws placeholders
// (component-scope.md §5). Unlike wire it changes
// sizes, which a flow page measures as the browser lays them out (ADR-007).
const MID = LOFI + `
  :root { --series-1: #dfe3ea; --series-2: #74829b; --series-3: #b7c0cf; --series-4: #3f4a5c;
          --accent: #74829b; --padded: 20px; --page: #eceef2;
          /* The accent for what must stand out: the main action, the current choice. */
          --accent-strong: #4a5872;
          /* Depth has three levels: the page, what is raised on it, and what floats over it. */
          --raised: 0 1px 2px rgba(20, 26, 38, .06), 0 1px 4px rgba(20, 26, 38, .08);
          --floating: 0 2px 4px rgba(20, 26, 38, .08), 0 8px 20px rgba(20, 26, 38, .18); }
  .size-sm { font-size: 12px; } .size-md { font-size: 14px; }
  .size-lg { font-size: 20px; } .size-xl { font-size: 28px; }
  .appbar-title, .playingcard-rank, .progress-ring .progress-value { font-size: 28px; }
  /* Unframed only: a frame's border, corners and shadow are its bezel. */
  .screen:not([class*="frame-"]) { border: none; border-radius: 12px; box-shadow: 0 1px 3px rgba(20, 26, 38, .08); }
  .screen-title { background: #fff; color: #141a26; border-bottom-color: #eef0f3; }
  .screen-body { background: #f6f7f9; }
  /* The window's title bar is the top border, so its buttons are a background
     drawn beneath it. The fill is the bar's colour, and white inside the borders. */
  .frame-desktop { border-color: transparent #d5dae2 #d5dae2;
                   background: ${WINDOW_BUTTONS} 12px 7px / 42px 10px no-repeat border-box,
                               linear-gradient(#fff 0 0) padding-box, #d5dae2; }
  .frame-phone, .frame-watch { box-shadow: 0 0 0 8px #2b3242; }
  .frame-tablet { box-shadow: 0 0 0 12px #2b3242; }
  /* The home indicator lies over the foot of the screen, and a bottomnav makes room for it. */
  .frame-phone, .frame-tablet { position: relative; }
  .frame-phone::after, .frame-tablet::after {
    content: ""; position: absolute; z-index: 3; left: 50%; bottom: 7px; width: 128px; height: 4px;
    transform: translateX(-50%); border-radius: 2px; background: #2b3242; }
  :is(.frame-phone, .frame-tablet) .bottomnav { padding-bottom: 22px; }
  /* A name with a picture shows it; any other is an outlined square. */
  .icon:not(.icon-glyph) { width: 18px; height: 18px; border: 1.5px solid currentColor; border-radius: 4px;
                           background: none; color: #5b6577; }
  .icon.icon-picture { border: none; border-radius: 0; }
  .icon-picture > svg { display: block; }
  .tab .icon:not(.icon-glyph) { color: inherit; }
  .statusbar .icon:not(.icon-glyph) { width: 14px; height: 14px; color: inherit; }
  .sidebar > .tab-active .icon:not(.icon-glyph) { background: none; color: #fff; }
  .card { border: none; border-radius: 12px; padding: 16px; background: #fff; }
  .card, .stattile, .listitem, .field { box-shadow: var(--raised); }
  /* What sits on a white surface takes the canvas fill, so it keeps an edge, and lies flat. */
  :is(.card, .toast, .sidebar) :is(.card, .stattile, .listitem, .field) { background: #f6f7f9; box-shadow: none; }
  /* An anchor: wraps its child in this inline style (components/registry.js). */
  [style*="position:absolute;z-index:1"] > :is(.card, .stattile, .listitem, .field) { box-shadow: var(--floating); }
  .box { border-color: #d5dae2; border-radius: 8px; }
  .text { color: #3a4252; }
  .heading, .stattile-value, .listitem-title, .progress-value, .chart-readout { color: #141a26; }
  .btn { border-color: #d5dae2; border-radius: 8px; background: #fff; color: #2b3242; }
  .btn-primary { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; font-weight: 600; }
  .input { border-color: #d5dae2; border-radius: 8px; color: #8a93a3; }
  .input-underline { border-color: #8a93a3; border-radius: 0; }
  .input-filled { color: #141a26; }
  .search { border-color: #d5dae2; }
  .image { flex-direction: column; gap: 4px; background: #e4e8ee; color: #6b7385; border-radius: 8px; }
  /* The picture symbol shrinks to leave the name its room, and is not drawn
     under 12px high, where it would be a speck. */
  .image::before { content: ""; flex: 0 1 24px; min-height: 0; width: 32px; background: currentColor;
                   mask: ${PHOTO} center / auto clamp(0px, (100% - 12px) * 999, 100%) no-repeat; }
  .placeholder { border-color: #c6ccd6; border-radius: 8px; color: #8a93a3;
                 background: repeating-linear-gradient(45deg, #f3f5f8 0 6px, #e9ecf1 6px 12px); }
  .badge { background: var(--series-2); color: #fff; }
  .avatar { background: #d5dae2 ${PERSON} center / cover; }
  .link { color: var(--accent); text-decoration: none; font-weight: 500; }
  .tab { color: #6b7385; }
  .tab-active { color: #141a26; text-decoration-color: var(--accent-strong);
                text-decoration-thickness: 2px; text-underline-offset: 6px; }
  /* A bottomnav's current icon sits on a pill, which takes no room. */
  .bottomnav > .tab-active { color: var(--accent-strong); }
  .bottomnav > .tab-active .icon { position: relative; isolation: isolate; }
  .bottomnav > .tab-active .icon::before { content: ""; position: absolute; z-index: -1; inset: -3px -11px;
                                          border-radius: 999px; background: var(--series-1); }
  .check { border-color: #b7c0cf; }
  .check-on { background: var(--accent) ${TICK} center / contain; border-color: var(--accent); }
  .stattile { border: none; border-radius: 12px; padding: 16px 20px; background: #fff; }
  .stattile-label, .progress-caption, .chart-legend, .chart-axis, .rating-caption { color: #6b7385; }
  .navbar { background: #fff; border-bottom-color: #eef0f3; }
  .banner { background: #e4e8ee; color: #3a4252; }
  .sidebar { background: #fff; border-right-color: #eef0f3; }
  .sidebar > .text { color: #8a93a3; }
  .sidebar > .tab { border-radius: 8px; }
  .sidebar > .tab-active { background: var(--accent-strong); }
  .divider { border-top-color: #e6e9ee; }
  .select { border-color: #d5dae2; border-radius: 8px; }
  .section { background: #eef0f3; }
  .footer { background: #2b3242; }
  .chip { border-color: #d5dae2; border-radius: 999px; }
  .chip-selected { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; }
  .accordion { border-color: #d5dae2; }
  .field, .listitem { background: #fff; border-radius: 8px; }
  .tree { color: #3a4252; }
  .treeitem-row { border-radius: 8px; }
  .treeitem-active { background: #e4e8ee; color: #141a26; }
  .table > .stack { border-bottom-color: #eef0f3; }
  .table > .stack:first-child { background: #f1f3f6; border-radius: 6px; }
  .table > .stack:first-child .text { color: #6b7385; }
  .toast { border: none; border-radius: 12px; box-shadow: var(--floating); }
  .chart-plot { border-bottom-color: #e6e9ee;
                background: repeating-linear-gradient(to top, #eef0f3 0 1px, transparent 1px 36px); }
  .chart-bar { width: 18px; border-radius: 4px 4px 0 0; }
  .chart-callout { border-radius: 8px; }
  .playingcard { background: #e4e8ee; border-color: #d5dae2; border-radius: 8px; }
  .playingcard-selected { border-color: var(--accent-strong); }
  /* The anchor is a desktop. A phone has no room for its spacing: a three-up
     grid of cards would wrap their captions, so a phone keeps lofi's. */
  .frame-phone { --padded: ${style.PADDED}px; }
  .frame-phone .card { padding: ${BOX_PAD}px; }
`;

// The stylesheet of each fidelity stop (component-scope.md §5). A stop is only
// a stylesheet: the markup is the same at every stop, so render() never sees it.
const STOPS = { lofi: LOFI, wire: WIRE, mid: MID };

module.exports = { STOPS };
