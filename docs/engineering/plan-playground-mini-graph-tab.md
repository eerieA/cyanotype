# Cyanotype playground: Graph tab plan

Dec 18, 2026

## Goal

The playground gets a Graph tab (an analogy for it can be a mini map of a large open world RPG game map) that draws each flow in the source as a pure node graph: steps, decisions and terminals as small labelled boxes, joined by their `to` edges. A draggable divider between the editor and the tabbed area comes first, so the tabs get the height a graph needs. This builds two entries of `docs/engineering/deferred-features.md`: “A node graph of a flow file” and “A draggable divider”.

Why a graph when the preview already draws the flow:

- **Pure structure.** The preview’s nodes are rendered screens, which bury the graph for a reader who wants nodes and edges only.
- **Large flows.** `examples/acceptance/mobile-app-ux-journey.ui` has 32 nodes and 41 edges; its preview is a wall of screens.
- **Broken sources.** A source that parses but fails validation leaves the preview stale, while the graph still redraws.
- **Navigation.** Clicking a node jumps to its line.

## Settled answers

| Question | Answer |
| --- | --- |
| Where does the graph go? | A third tab, Graph, after Problems. Not beside the outline: the column is about 500px wide whatever the divider does. |
| What comes first? | The draggable divider, which is wanted soon anyway. |
| Node shape? | Rounded boxes, more space-efficient than circles. |
| A `to` naming no node? | A red stub edge. If that proves costly, leave the edge out silently. |
| Edges in one column, or skipping columns? | Modelled on `src/flow/draw.js`. |
| Several flows in one file? | All of them, as separate subgraphs. If that proves hard, only the flow the caret is in. |

## Design decisions

**Shape.** Every node is a rounded box with its drawn text (`caption:` or its name), plus a light cue borrowed from the flow page:

- a step: a plain box
- a decision: a box with a small diamond mark
- a terminal: a box with the flow page’s stacked-card shadow

**Layout.** The flow page’s own grid. `placeNodes` in `src/flow/page.js` is exported and the boxes sit in a CSS grid with the same columns and rows, so the graph and the preview agree on where each node is. The browser lays the boxes out; edges are routed from their measured boxes, as `draw.js` does.

**Edges.** An edge leaves the whole node: in a pure graph `from:` has no control to attach to. Only `label:` is drawn on it.

- Within one column: a straight drop or climb (`draw.js`, `straight`).
- To a later column: an elbow through the gap, one lane per edge that climbs or drops (`draw.js`, `elbow` and `lanes`).
- To an earlier column: a new rule, since `draw.js` has none. It leaves the source’s left side and enters the target’s right side, through a lane of the gap right of the target. No example has one (30 forward, 19 within a column, 0 backward), but a cycle such as a back link is legitimate.
- The helpers live inside `drawFlows`, which `page.js` inlines with `toString()`, so they are copied, not imported.

**Broken edges.** A `to` naming no node draws a short red stub out of its source, ending in an ×, with a tooltip “no node named ‘X’”.

**Several flows.** Each flow is its own titled block, stacked down the tab. Layout is already per flow.

**Sources that fail validation.** The graph is cleaned before layout: nodes in the wrong place and unlabelled nodes are dropped, and a bad `row:` counts as unset. A step with no screen is still a node. Where two nodes share a name, edges to it go to the first, as in the validator.

**Gotcha.** A hidden panel measures as zero, so edges are routed when the Graph tab is shown, not when the parse changes.

## Steps

Steps 1 and 2 are independent; both come before step 3. Each step is its own commit, asked for before it is made.

1. **Draggable divider** between the editor and the tabbed area, replacing the fixed 45% (`.tab-panel` in `playground/playground.css`). It follows the WAI-ARIA window splitter pattern: `role="separator"`, arrow keys, pointer drag. It works when the panes stack on narrow screens. Its position is not saved across reloads.
   - Verify: screenshots of the built playground at a few window heights, dragged and moved by keyboard; `npm test` passes.
2. **Shared graph extraction.** `flowGraph(flow)` in `src/flow/validate.js` returns the nodes, the name lookup, and each edge with its target or `null`. `resolveFlow` uses it too, so the validator and the graph cannot disagree. `placeNodes` is exported from `src/flow/page.js`. `playground/compile.js` exposes both.
   - Verify: `npm test` passes and the diagnostics are unchanged.
3. **The Graph tab**, after Problems, in `playground/playground.js` and `playground.css`. A screen file shows a note that the source has no flow. Like the outline, it is built from the latest source that parses, rebuilt only when the parse changes, and dimmed while the source does not parse. Clicking a node jumps to its line; the node at the caret is highlighted.
   - Verify: screenshots of `mobile-app-ux-journey`, a two-flow source, a backward edge, and a `to` naming no node.
4. **Smoke test** in `test/smoke.mjs`. For each flow example, the Graph tab draws as many boxes and edges as the source has. A source with a dangling `to` draws exactly one red stub.
   - Verify: `npm test` passes, and fails when a box or an edge is dropped on purpose.
5. **Docs.**
   - `docs/engineering/architecture.md` §4, The playground: the divider and the Graph tab.
   - `docs/engineering/deferred-features.md`: remove both entries. Its entries for graph edges that go around boxes, and for a graph viewer outside this repo, are already written.
   - `README.md`: the playground sentence mentions the graph.
   - Verify: `node src/docs-gen.js --check` passes; no em or en dashes in the changed prose.

Estimated size: 200 to 300 lines in `playground/`, plus the small exports in `src/flow/`.

## Progress

- [x] 1\. Draggable divider
- [x] 2\. Shared graph extraction
- [x] 3\. Graph tab
- [x] 4\. Smoke test
- [ ] 5\. Docs
