# Deferred features

Features considered and left for later, with what each would take. A feature listed
here is not a commitment to build it.

## Playground

- **Format and Minify buttons**, rewriting the editor's text with `format` and
  `minify` (`src/format.js`), as the CLI's `--format` and `--minify` do. The bundle
  would expose both through `playground/compile.js`. A source that does not parse is
  left as it is, since both throw the parser's error, which the Problems tab already
  lists. Selecting everything and calling `insert` (`playground/playground.js`) keeps
  the change on the textarea's undo stack, which setting its `value` would clear.
- **A code editor in place of the textarea.** CodeMirror 6 would add syntax
  highlighting and a lint gutter fed by the same diagnostics the list below the
  editor shows. The rest of the page does not depend on which editor it uses
  (`architecture.md` §4, The playground).
- **Autocomplete**, generated from the registry, which already holds each type's
  props and documentation (`src/components/registry.js`). The Structure tab already
  describes the type at the caret (`architecture.md` §4, The playground).
- **The outline as an ARIA tree.** Each row is a button, so a keyboard user tabs
  through every row of a long outline. The tree pattern would make it one Tab stop,
  moved through with the arrow keys, at about twice the outline's code.
- **Choosing among nodes on one line by column**, so `row { button "A" }` selects the
  `button` when the caret is on it. Tokens would need to record their column.
- **Graph edges that go around boxes.** In the Graph tab, an edge between two columns
  that are not side by side runs straight across the columns between, behind their
  boxes, so it can seem to touch a node it does not reach. The flow page draws such
  edges the same way when they run forward (`src/flow/draw.js`). Avoiding it takes routing that finds a
  clear path, such as a lane above or below the rows the edge would cross.

## Presenting a design

Both build on views, which draw one flow or one screen of a file
(`component-scope.md` §4.1). They serve a presenter who shows every flow at `wire`, then
one journey at `lofi`, then one or two of its screens at `mid`.

- **Numbered callouts on a screen.** `--screen "Start Page" --callouts` would number each
  control an edge leaves and list beside the screen where each leads, such as "2. BUS:
  BROWSE BY STOPS & BUS ROUTES". An edge with no `from:` leaves the whole screen, so it
  would be listed without a number. Everything shown is already in the file's flows, so
  the language does not change. Off unless asked for, so that a screen can be shown
  clean.
  - ADR-004 forbids marking a screen's markup for a flow, so the numbers are placed in
    the browser, finding each control as `src/flow/draw.js` does. That lookup is inside
    `drawFlows`, which is inlined with `toString()`, so sharing it is part of the work.
  - To settle: what to list when several flows show the same screen, as a main flow and
    a journey taken from it do.
- **A presentation that zooms.** `--present map.ui deck.html` would write one
  self-contained file that opens on every flow at `wire`. Clicking a flow's title opens
  it at `lofi`, clicking a screen opens it at `mid`, a key shows its callouts, and Esc or
  the browser's Back goes out again.
  - Each view would be a compiled page in an `<iframe srcdoc>`, as the playground's
    preview is, so each keeps its own stylesheet and a flow draws its edges as it does
    alone. A parent page opened from disk can reach into such a frame (checked in Edge),
    which catching the clicks needs. The file holds a page per view, so it grows with the
    number of screens.
  - The non-goal "No motion / interaction / animation" (`architecture.md` §6) would need
    to say that it is about the wireframes: here clicks move between views, and each
    view stays static.
  - Worth trying views and callouts in a real presentation first, to learn whether the
    zoom is missed.

## Outside this repo

Ideas for projects of their own, which this repo would support but not hold.

- **A graph viewer built on a layout library.** ELK's layered layout can keep a
  flow's stages as its layers while it minimises crossings and routes edges around
  nodes; React Flow adds panning, zooming and dragging. A force-directed layout would
  look freer but drop the stage columns, which are the author's own layout, so it
  suits a second view rather than the only one. The libraries and the build step they
  bring are the reason `architecture.md` §4, The playground, gives for splitting a
  tool out of this repo. What the viewer needs from here is a public entry point:
  `parse` and `flowGraph` exported through `package.json`, so it does not import
  from `src/`, whose layout may change. That entry is built when the viewer starts,
  not before.
