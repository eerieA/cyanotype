# cyanotype Architecture Decisions

The record of each architecture decision: its context, what was chosen, the
alternatives that lost and why, and the consequences accepted. `architecture.md`
owns the design as it stands; this file owns why it stands that way, so a decision
can be revisited from its reasons rather than rediscovered.

A record is not rewritten into current design. It changes by amendment in place,
stated as such, or by a new record that supersedes it, and its number never moves.

### ADR-001: Central component registry as single source of truth

**Status:** Accepted

**Context:** The DSL vocabulary (types, props, nesting) is scattered across the
renderer and unknown to the parser; there is no validation and no author docs.
Adding a component requires edits in multiple implicit places that drift apart.

**Decision:** Define every component once in `components/registry.js`. The
validator and renderer read it; author docs are generated from it. The parser
remains vocabulary-agnostic.

**Alternatives considered:**
- *Rules stay in the renderer (status quo)* - least work, but the drift and
  missing-validation problems remain unsolved. Rejected: doesn't address the
  stated goal.
- *OOP class hierarchy (Component→Container→Button…)* - conventional, but a
  component here is essentially a data record (props schema + a render function).
  Classes add ceremony (a file + subclass + registration per component) without
  buying polymorphism we need. See ADR-002.

**Consequences:**
- (+) Adding a component = one entry. Validation, rendering, docs stay in sync by
  construction.
- (+) Parser/vocabulary and vocabulary/syntax are independently changeable.
- (−) The registry entry becomes a mini-framework contract that must be kept
  stable; a bad registry shape is now a central risk (mitigated by ADR-003).

### ADR-002: Data-driven registry, not an OOP class hierarchy

**Status:** Accepted

**Context:** Components share one runtime shape (the AST node) and differ only in
*data* (which props, whether children, how to render). The conceptual taxonomy in
`architecture.md` §2 looks like inheritance, but the behavior that varies is a single
`render` function per type.

**Decision:** Express each component as a plain object with a `role` field and a
`render` closure. Roles are data, not classes. The `Component`/`Container`/… boxes
in `architecture.md` §2 are documentation of intent only.

**Trade-offs:** We give up compile-time type hierarchies and method overriding in
exchange for a flat, greppable, zero-boilerplate registry that a docs generator
can trivially walk. For a lookup-table-shaped domain, data wins over classes.

### ADR-003: AST node shape is the frozen contract

**Status:** Accepted

**Context:** `{ type, label, props, children }` already insulated the renderer
from the indentation→brace syntax change. The new validate stage sits *between*
parse and render.

**Decision:** Keep the AST node shape frozen as the contract across all stages.
The validator may *annotate* nodes (e.g. fill prop defaults) but must not change
the shape. New per-stage data rides in a separate `ctx`/diagnostics channel, not
on the node.

**Consequences:** (+) Any stage can be rewritten in isolation as long as it honors
the shape. (−) Cross-cutting data (source line numbers for errors) must be carried
alongside, not stuffed into the node. Two additions are sanctioned: `line`, the
source line the parser attaches for diagnostics, and `repeat`, the `x:` count (1 when
unwritten), which is syntax the parser reads and the renderer expands
(`architecture.md` §3).

### ADR-004: Screen-flow diagrams as a second layer over the screen layer

**Status:** Accepted

**Context:** The reference corpus contains two genres - screen wireframes and
screen-flow diagrams - and in the flow diagrams *every graph node is a wireframe*
(see `component-scope.md` §1). General diagram languages (Mermaid, PlantUML, D2) are
awkward at both genres for one reason: they offer a graph whose node content is a
string, not a component tree.

**Decision:** Two layers with a strict one-way dependency. **Layer 1 (screen)** is a
tree of components - the vocabulary in `architecture.md` §2. **Layer 2 (flow)** is a
graph whose nodes *reference* Layer-1 screens by name, plus decision/terminal nodes,
labeled edges, stages, and notes. Flow references screens; **a screen never knows it
is in a flow.**

Layer 2 consumes Layer-1 output as opaque boxes. What it receives is each screen's
rendered **geometry** - its size, plus a table of named anchors with their rects -
and never the component tree. Edge addressing is why the table is needed: an edge
may target `screen.element` (the corpus draws arrows from specific controls), and a
bounding box alone cannot locate a bar inside a screen. The relationship stays
read-only in both directions - Layer 2 addresses an anchor, never modifies it, and
a screen is rendered without knowing whether anything addresses it.

This wording is narrower than it first was ("needs each screen's rendered size,
never its internals"), which the routing spike showed to be unimplementable: no
edge can leave a specific control if a size is all that crosses the boundary. The
anchor table makes addressing possible while keeping the tree on Layer 1's side.
What may be addressed, and how an edge names it, is a separate question, settled in
ADR-006. (Amended: this sentence first said "containers, not arbitrary leaves",
which ADR-006 narrows.)

**Alternatives considered:**
- *Screens only; flows drawn elsewhere* - halves the value. The corpus's flow
  diagrams are wireframe-valued graphs, which is the gap no existing tool fills.
- *One flat language mixing layout and graph constructs* - rejected: without the
  one-way dependency, flow concerns leak into the screen tree and a screen stops
  being renderable alone.
- *General-purpose flowchart support (swimlanes, system boundaries, data stores)* -
  rejected as a non-goal. A node that is not a screen dissolves this DSL's only
  advantage over Mermaid.

**Consequences:**
- (+) Layer 2 adds no component vocabulary - six node/edge kinds and a reference.
- (+) A screen renders alone; a one-screen flow renders as that screen.
- (+) One screen may be referenced by many steps, for free.
- (+) No scaling policy is needed: a flow is single-device, so every node shares one
  frame. Layer 2 holds screens as opaque rendered boxes and could not relayout a
  watch screen to desktop width even if asked - see `component-scope.md` §2.
- (−) Layer 2 needs a positioning model, which the box model does not supply (see
  `architecture.md` §7).
- (−) Layer 1 must be finished first; the layer's cheapness depends on screens being
  self-contained.
- (−) The render stage must emit the anchor table, so it acquires a second output
  besides HTML. Computing an anchor's position is layout arithmetic the renderer
  otherwise delegates entirely to the browser, and that arithmetic is exact only for
  the constrained anchors `component-scope.md` §4 admits.

### ADR-005: A fidelity stop is a stylesheet, and the markup never changes with it

**Status:** Accepted

**Context:** `component-scope.md` §5 asks for three fidelity stops, `wire`, `lofi`
and `mid`, rendered from one source. As Layer 1 was built, two kinds of value a stop
should change ended up written inline, where no stylesheet can override them: the
type size a `size:` class draws at, and a chart's series shades. So "a stop selects a
stylesheet" no longer held as built, and the stops could not be added without
deciding how a stop reaches what is drawn.

**Decision:** Keep the stop out of `render`. Inline styles carry only what the
author wrote or the content requires; anything a stop could change is a class or a
CSS variable, defined by each stop's stylesheet (`architecture.md` §3). An entry
whose markup, not only its look, must differ at a stop is given the stop as a named
exception, recorded in `architecture.md` §3.

**Alternatives considered:**
- *Pass the stop to `render`, which reads per-stop value tables from `ctx`* - keeps
  today's markup unchanged and lets a stop change markup anywhere. Rejected: a stop's
  look is split across its stylesheet, its tables and any branches; rendered output
  is fixed to one stop; every new entry must remember to read the tables, and
  forgetting one draws a stop wrong silently; `ctx` widens with style data. A
  guard against branching on the stop's name would be convention only.
- *A `render` per stop in each entry (`render: { wire, lofi, mid }`)* - total
  freedom per stop. Rejected: three drawings of every type kept in step by hand,
  which breaks "the same source renders at any fidelity" in practice and multiplies
  the registry ADR-001 keeps to one entry per type; a missing variant falls back
  silently.
- *A pass after render that rewrites `lofi`'s HTML into another stop* - leaves
  `render` untouched. Rejected: it is a second renderer coupled to the first one's
  markup, broken by any markup change, with nothing to catch the break.

**Consequences:**
- (+) A stop's look is read in one place, its stylesheet; `render` and `ctx` are
  unchanged.
- (+) A screen's markup is identical at every stop, which is a mechanical test that
  fidelity is style only, and one rendered screen can be shown at any stop, which
  suits Layer 2's consumption of rendered output (ADR-004).
- (+) A new type owes the stops nothing beyond emitting classes.
- (−) The markup changes as each inline kind becomes a class or a CSS variable:
  first the two above, then the padding the `padded` flag stands for, which the
  first pass missed (`examples/login.ui` among both).
- (−) A stop that needs different markup pays for a named exception, which is the
  first alternative above for that entry alone. If exceptions multiply, this
  decision is revisited rather than extended entry by entry.

### ADR-006: An edge names its source by quoting a control's label

**Status:** Accepted

**Context:** ADR-004 lets an edge leave an element inside a screen, and the anchor
table carries that element's rect. What an author writes to name the element was
left open, and it blocked writing any Layer-2 document. Containers carry no label
(`architecture.md` §2), so there was nothing stable to name them by. Both Layer-2
verification targets (`component-scope.md` §6) were checked against the choice:
every edge that leaves a point inside a screen leaves a control with visible text,
in `HealthMes` ("Reply with voice", "Inbox") and in `mobile-app-ux-journey`
("TAKE ME SOMEWHERE", "RAIL STATION / LINE #2", "CONFIRM TRIP").

**Decision:** An edge names its source by quoting the label of an element in the
source screen, matched exactly and whole, against labels the author wrote. (The
flow syntax is Layer 2's to settle; `menu["SITTERS"]` stands for it here.) The
screen's source is not touched. The render stage resolves the name to an anchor:

- the element itself, when every container above it stacks its children
  vertically, so its x and width are its parent's and exact;
- otherwise the outermost container above it that lays its children side by side
  (a row, a tab bar, a grid), whose rect is exact where the element's is not
  (`component-scope.md` §4).

No match is an error, and so is more than one. A label found only in `x:` copies is
an error asking the author to write the addressed item out: the copies are N
elements with one source, and no single one of them is named.

**Alternatives considered:**
- *Positional paths (`menu.col.4`)*, which the routing spike used - no vocabulary.
  Rejected: inserting a block above renumbers every anchor below it, so an edge moves
  to another control silently.
- *The quoted label on containers (`row "tabbar"`)* - no new syntax. Rejected:
  everywhere else a quoted string is text the screen draws, and a name drawn nowhere
  breaks that; it also writes a flow concern into the screen, the leak ADR-004 exists
  to prevent.
- *A name prop (`row name:tabbar`)* - explicit and never drawn. Not adopted: it is
  the same leak, made honest, and it fails silently when the name sits on the wrong
  element. Kept in reserve (see Consequences).
- *A sigil (`row @tabbar`)* - the name prop, terser. Rejected: `#` is taken by
  comments, and a new kind of header word breaks the parser's rule that every word
  is a label, a prop or a flag.
- *The component type, where unique in the screen (`menu.bottomnav`)* - nothing to
  write. Rejected: it fails on the first screen with two cards or two rows, so it
  cannot stand alone.
- *Always the enclosing container*, as `component-scope.md` §4 first read. Rejected:
  it gives stacked controls one shared origin, where the corpus draws each from its
  own control (`HealthMes` Notification screen 4's two reply buttons;
  `mobile-app-ux-journey`'s list rows in 2A through 4B).

**Consequences:**
- (+) Layer 1 gains nothing: containers keep no label, and a screen does not know
  it is addressed, which is ADR-004's one-way dependency taken literally.
- (+) Every failure is loud. Edited copy finds no match, repeated text finds two.
  Inserting or moving blocks never redirects an edge, and moving a control moves
  its edges with it.
- (+) Stacked controls get their own anchors, so the corpus's per-control dots are
  reproduced wherever controls stack.
- (−) A control's copy becomes load-bearing for every flow that addresses it.
- (−) Controls side by side still share their row's anchor (`mobile-app-ux-journey`
  1A's BUS and RAIL); the edge's label, or the decision it enters, says which.
- (−) Only labels are matched, so text written as a prop, such as a `search`'s
  placeholder, cannot be addressed; an author who needs an edge there writes the
  control with a label.
- (−) A source with no text of its own cannot be addressed. `HealthMes` Screen Map
  screen 5 draws two swipes from a card; they are drawn from the whole screen, as
  its note ("User can swipe down") already states. If a real case needs an
  unlabelled source, the reserved answer is the name prop above, adopted by
  amending this record.
