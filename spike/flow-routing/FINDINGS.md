# Spike findings - Layer-2 arrow routing

Throwaway prototype per `docs/engineering/build-plan.md` §3.2. Two screens
(`pet-sitting/02menu` → `03pet-sitters-list` at reduced fidelity), one edge from
the tabbar to the sitters screen.

```
node spike/flow-routing/flow.js              # -> out.html
node spike/flow-routing/verify.js <fixture>  # arithmetic vs. real browser layout
```

Fixtures: `02menu.ui` (no wrapping), `04wrap.ui` (wrapping, comfortably
mid-line), `05edge.ui` (text tuned to sit on wrap boundaries).

## The two questions, answered

**1. Can two screens be placed on an author-declared grid with an orthogonal
arrow routed between them, in static HTML/CSS/SVG, with no layout engine? - Yes.**

Screens are absolutely positioned by declaration order; the edge is a 4-point SVG
polyline in a canvas-sized overlay. `flow.js` is ~120 lines and needs no graph
library. The author-placed grid recommended in `component-scope.md` §6 is
adequate for the simple case, which is all this spike tested.

**2. Does `screen.element` addressing survive Layer 2 seeing screens as opaque
boxes? - Yes, via a manifest, but only for container-level anchors.**

The render stage emits `{ size, anchors: { name → {x,y,w,h,certain} } }` in
screen-local coordinates. Layer 2 consumes only that: `flow.js` imports
`manifest` and never the parser, renderer, or AST. The import list is what
enforces the boundary, and it held.

ADR-004's wording needs widening. "Needs each screen's rendered size, never its
internals" is too narrow - a bounding box cannot locate a bar inside a screen.
The claim should be **rendered geometry**: size plus an anchor table. Still
opaque in the way that matters (no tree access, read-only), but strictly more
than a size.

## What changed: leaf anchors → row anchors

The first version anchored edges to individual leaves (the SITTERS button). That
required predicting flex layout including per-glyph text widths, and produced:

```
worst-case error: dx=15px dy=5px      (leaf-anchored, 02menu.ui)
```

The 15px horizontal error accumulated along the row - HOME off by 1px, SETTINGS
by 15px - because each item's text-width estimate shifted every item after it.
On a 62px-wide button that is enough to point an arrow at the wrong tab.

**Anchoring to containers instead removes the horizontal question entirely.** A
column child's x and width are the container's, known exactly; only its y is
computed, by summing preceding siblings' heights. The router consumes `from.y`
and the screen's edge, so the axis that could not be computed is also the axis
nothing needs.

Measured (`verify.js`, container anchors):

| Fixture | worst dy | notes |
|---|---|---|
| `02menu.ui` | **0px** | no wrapping |
| `04wrap.ui` | **0px** | three wrapped blocks above the anchor |
| `05edge.ui` | 57px | text tuned to wrap boundaries; **flagged uncertain** |

The horizontal error is gone by construction. `dx` read −1px throughout, which
was a `.screen` border not modelled in the metrics constants - uniform, and
irrelevant to routing. Since modelled: `SCREEN_BORDER` in
`src/components/style.js`. It had been hidden on the y axis by a 1px over-count
in the 13px line height, so the two were fixed together, and every anchor now
reads 0 on all four axes outside the wrap error below.

## The residual problem, and how it is handled

One unknown survives: **a text node's height depends on its wrapped line count,
and predicting that needs the font.** `05edge.ui` isolates it - five strings
whose natural width lands within a few px of the 309px content width. Three were
predicted to wrap to two lines when the browser fit them on one, and each
mispredicted line cost a full 19px line-height that propagated down the screen:

```
dy: 14 → 33 → 52 → 57       (accumulating down 05edge.ui)
```

Measured cause: the real average advance for those strings is ~6.6 px/char
against the 7.0 assumed - a 6% error, harmless mid-line, decisive at a boundary.
**This is not fixable by tuning the constant.** A proportional font has no
correct per-character value; `iiii` and `WWWW` bracket any choice.

So `measure.js` does not guess past it. Each height carries a `certain` flag,
set by testing whether a ±20% tolerance band around the width estimate falls
entirely inside one line count. Text near a boundary fails that test, and the
uncertainty propagates to every anchor below it in document order - correctly,
since a mispredicted line really does shift everything after it.

Two implementation notes worth keeping if this model is adopted:

- **The band decides certainty; the estimate stays the unbiased midpoint.**
  Reporting the pessimistic count as the height inflates every uncertain block by
  a line - it regressed `02menu` from 0px to 19px when tried.
- **Propagation makes the flag pessimistic in practice.** In `02menu` only the
  first `box` is genuinely near a boundary, but everything below it inherits the
  flag, so no anchor on any fixture reports `certain: true` - even those measured
  exact. The flag as built is sound but blunt: it says "this screen contains
  wrap-ambiguous text above the anchor", not "this anchor is wrong".

That bluntness is the honest state of the model. It is fine for a diagnostic
(warn the author) and too coarse for a decision (choose a routing strategy).
Sharpening it means measuring text properly, which is the browser-measurement
option below.

## What this implies for the design

The row-anchor model makes option 3 the cheap default and leaves the others as
escape hatches:

1. **Constrain the addressable set to containers** (implemented here). Zero
   dependencies, static output, exact whenever no wrap-ambiguous text sits above
   the anchor. Cost: an edge cannot originate at a specific control - it
   originates at the bar containing it, with the edge label carrying the
   specificity ("tap SITTERS"). Against the corpus this is a small, real fidelity
   loss: `mobile-app-ux-journey` and `HealthMes` draw a dot on the control
   itself. It should be recorded as a scope decision in `component-scope.md` §4,
   not absorbed silently.

2. **Measure headless in the browser.** Exact by construction, deletes the
   line-count question and the metrics-constant duplication, and would let leaf
   anchors return. Cost: Layer 2 acquires a browser dependency - though
   `.claude/skills/run-cyanotype` already assumes a system browser.

3. **Let the browser place the arrows** - emit one document, screens laid out by
   CSS, edges drawn by an inline script reading `getBoundingClientRect` at load.
   No Node-side geometry at all. Cost: output stops being a static artifact.

Options 2 and 3 are the same trade in different places, and both dissolve the
residual problem rather than flagging it. Worth revisiting if the `certain` flag
proves too blunt in practice, or if the corpus's dot-on-a-control fidelity turns
out to matter.

## The overshoot, and the `fill` flag

The first row-anchored render put the highlight and the arrow's origin well to
the right of the four tabbar buttons. The anchor was correct - the row really
was full-width - but the buttons shrink-wrapped their labels and left the rest
empty, so the arrow appeared to start in blank space. For a tool whose output is
looked at, that is a correctness problem, not a cosmetic one.

Fixed in the renderer, not in the spike: a `fill` flag on `row` gives its
children `flex: 1`, so they divide the row evenly. Buttons additionally get
`min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap`,
which lets the **browser** truncate a label that no longer fits - measured
against the real font, so the line-count problem above has no analogue here.

Three things this settled that are worth keeping:

- **`fill` is opt-in, and must be.** Making `flex: 1` global broke
  `examples/login.ui`: its `row justify:flex-end { button "Cancel" button "Sign
  in" }` relies on shrink-wrapped buttons to have something to right-align, and
  stretched buttons made `justify:` a no-op. A nav bar and an action row want
  opposite behaviours.
- **Truncation is a padding problem before it is a font problem.** With the
  default `padding: 8px 16px`, a ~70px tab spends 32px on padding and rendered
  `HO…` for "HOME". Filled buttons get 6px side padding instead; the same bar
  then renders HOME / PETS / SITTERS in full and truncates only `SETTIN…`, which
  is the genuinely longest label.
- **Counting characters in the renderer was considered and rejected.** Computing
  "how many characters fit in 78px at size `l`" is the same font measurement that
  fails in `05edge.ui`, and it fails the same way: truncation is *all* boundary,
  so a 6% advance-width error decides whether "SETTINGS" fits. It would also put
  text measurement into Layer-1 rendering, where the browser currently does all
  of it. CSS gets the identical author-facing loop - see a truncated label,
  choose a smaller size - with correct measurement and no new machinery.

The geometry is unaffected: `flex: 1` redistributes width within a row, and the
row-anchor model reads only y and height. All three fixtures re-measured
unchanged after the change.

A filled row is also *more* predictable for `measure.js` than a shrink-wrapped
one - n children of `(width - (n-1)*gap)/n` each, with no glyph measurement - so
if leaf anchors are ever wanted back, they are exact inside a `fill` row. Not
pursued here, since the row anchor is sufficient.

## Incidental observations

- **The stylesheet is the real source of truth for geometry, and `measure.js`
  duplicates it.** `TITLE_H`, `BTN_H`, `BOX_PAD` and the line-height table are
  hand-mirrored from `src/renderer.js`. Two of them were wrong on first write
  (a uniform 5px `dy`). If measurement stays in Node, these constants must be
  exported from one place, not copied - and that pushes toward
  `components/style.js` in `architecture.md` §4 owning them.
- **`x:` repetition breaks anchor naming.** Anchors are keyed positionally
  (`col.4`) or by label; eight repeated cards produce eight anchors competing for
  one name. Addressing must say *which*, or repeated subtrees must be
  unaddressable. Not currently an open question anywhere.
- **Naming containers is unresolved, and row-anchoring makes it sharper.**
  Positional names (`col.4`) are brittle under editing - inserting a block above
  renumbers every anchor below. Labels are stable but containers are unlabeled
  today, so anchoring would require authoring a name on the bar. That is a
  source-token cost (`component-scope.md` §8) paid only on addressed containers,
  which seems right, but it is a language addition and needs deciding.
- **`.screen` has `margin: 0 auto` and a hardcoded 375px width**, both of which
  fight absolute positioning; `flow.js` overrides the margin with `!important`.
  When `frame:` (`component-scope.md` §3.0) lands, that width becomes per-screen
  and the override should disappear.
