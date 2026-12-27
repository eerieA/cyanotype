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
The validator may *annotate* nodes but must not change the shape. New per-stage data rides in a separate `ctx`/diagnostics channel, not
on the node.

**Consequences:** (+) Any stage can be rewritten in isolation as long as it honors
the shape. (−) Cross-cutting data (source line numbers for errors) must be carried
alongside, not stuffed into the node. Three additions are sanctioned: `line`, the
source line the parser attaches for diagnostics; `end`, the line of the node's closing
`}` (its `line` when it has no block), which the playground reads to tell which block a
line falls in; and `repeat`, the `x:` count (1 when unwritten), which is syntax the
parser reads and the renderer expands (`architecture.md` §3). (Amended: this record's
example of an annotation was filling prop defaults; ADR-008 fills them at render
instead, and the validator as built never changes the tree. Amended again to sanction
`end`: like `line`, it is a source position the parser attaches and no stage reads,
and carrying it alongside would change what `parse()` returns for every caller.)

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
which ADR-006 and ADR-007 replaced.)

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
- (−) Layer 2 needs each screen's geometry, which the renderer does not have,
  because it delegates layout to the browser. ADR-007 measures it in the browser.
  (Amended: this first had the render stage compute the anchor table by layout
  arithmetic, exact only for the constrained anchors `component-scope.md` §4 then
  admitted.)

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

### ADR-006: An edge names a control by its label, or a region by its name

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
screen's source is not touched. The element named is the anchor, wherever it sits.

(Amended: the anchor was first the element only when every container above it
stacked vertically, and otherwise the outermost container laying it side by side,
because arithmetic could not place a control along a row. ADR-007 measures in the
browser, where every element's position is exact, so the fallback went.)

(Amended: a container may carry a `name:`, such as `column name:editor`, and an edge
may name it as it names a label. This record first kept the prop in reserve for a real
case of a source with no text of its own. Lichra, a desktop note app, is that case:
ctrl+F opens a find panel from its edit area, a column between a sidebar and a
preview, and closing the panel returns there. Drawn from the whole window, the edge
loses which region the key acts on. The same case has edges that end at a region, so
an edge's other end is named by the same rule, with `into:`, and so is the place a
step's `part-of:` screen is changed in. The parser drops quotes, so a label and a name
cannot be told apart; both are looked among at once. A name is unique in its screen.)

(Amended: `input` and `search` take `name:` too. They have no label, only a placeholder
or a value, so they lack a text to be named by as a container does. Lichra's search box
opens its results when typed in, and had to be wrapped in a column that meant nothing in
the design. An edge treats a named field as a control and not as a region, so it leaves by
the side that crosses least. Matching a field by its placeholder was rejected: a "Find"
field beside a "Find" button would become ambiguous, in files that compile now.)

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
- *A name prop (`row name:tabbar`)* - explicit and never drawn. Not adopted
  for controls, whose label already names them: it is the same leak, made honest, and
  it fails silently when the name sits on the wrong element. Adopted for containers by
  the amendment above, which have nothing else to be named by.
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
- (+) A screen does not know it is addressed, which is ADR-004's one-way dependency
  taken literally: a `name:` is the screen's own source, and is in its markup whether
  or not a flow uses it.
- (−) A `name:` is in a screen mainly for flows to use, the leak this record first
  avoided. It is limited to the types that lay out a region and to the text fields, and
  costs nothing where it is not written.
- (−) A name on the wrong container is not caught. Only the drawing shows it.
- (+) Every other failure is loud. Edited copy finds no match, repeated text finds two.
  Inserting or moving blocks never redirects an edge, and moving a control moves
  its edges with it.
- (+) Every addressed control is its own anchor, so the corpus's per-control dots
  are reproduced, side-by-side controls included (`mobile-app-ux-journey` 1A's BUS
  and RAIL).
- (−) A control's copy becomes load-bearing for every flow that addresses it.
- (−) Only labels are matched, so text written as a prop, such as a `search`'s
  placeholder, cannot be addressed; an author who needs an edge there gives the field
  a `name:`. Nor can an `icon`, whose label names a glyph and is never
  drawn as text for ADR-007's script to find; the compiler rejects it.
- (−) Labels repeat in real trees, as a folder and a file in it may share a name, and an
  edge cannot tell two that are both drawn apart.
- (−) A leaf with no text of its own, such as an `image` or an `avatar`, cannot be
  addressed unless a named container is put around it.

### ADR-007: Layer 2 measures anchors in the browser, when the flow page loads

**Status:** Accepted

**Context:** ADR-004 has Layer 2 consume each screen's geometry: its size and its
anchors' rects. The routing spike computed that geometry in Node, by arithmetic
that mirrors the stylesheet (`spike/flow-routing/FINDINGS.md`, in git history since
the spike was retired). It was exact for
seven types in vertical stacks and failed in two ways it could not fix: a control's
position along a row needs per-glyph text widths, and a text block's height needs
its wrapped line count, which needs the font. Layer 1 has since grown to 45 types
drawn at three stops, and each type would need its own height formula, kept in step
with each stop's stylesheet by hand.

**Decision:** A flow compiles to one HTML page, and its geometry is measured in that
page, by the browser that lays it out. The compiler emits the screens, placed by CSS
on the author's grid, and resolves every edge's name against the source (ADR-006),
so a name that matches nothing, or more than one thing, fails at compile time. An
inline script, run when the page loads, reads the real box of each addressed element
and each screen, and draws the edges in an SVG layer over them. Node computes no
geometry.

The script also writes what it measured into the page: the anchor table, each
anchor's name and rect. The measurement stays visible rather than consumed: a DOM
dump of the page (the smoke test already takes one) prints it, and a test
can assert on it.

**Alternatives considered:**
- *Arithmetic in Node*, as the spike built - static output, no browser anywhere.
  Rejected: a second, partial layout engine copying the stylesheet for every type
  at every stop, exact only for vertical stacks, and anchors below wrapping text
  flagged uncertain (in the spike, every anchor on every fixture).
- *Measure in a headless browser at compile time* - exact, and the output needs no
  script. Rejected: `cli.js` would require Chrome or Edge to compile a flow, a
  dependency for every author where today only the screenshot driver needs one.

**Consequences:**
- (+) Every anchor is exact, along a row as well as down a stack, at every stop,
  which is what let ADR-006 drop its fallback to the row.
- (+) No geometry is copied from the stylesheet, and an uncertain anchor no longer
  exists, so the question of how to surface one is gone.
- (+) The compiler keeps its zero dependencies.
- (−) A flow's arrows need JavaScript: with scripts off, the screens show and the
  edges do not. Headless browsers run the script, so the driver's PNG is unaffected.
- (−) A geometry failure happens in the viewer's browser, not at compile time. Names
  are resolved before that, so what is left to fail at load is the drawing itself.
- (−) The script must find the addressed element in a screen's markup, and ADR-004
  forbids that markup changing because a flow addresses it. A region carries its
  `name:` as an attribute (ADR-006). A control is found by its text:
  the one element in the screen's body whose whole text is the quoted label, the
  deepest where a wrapper's text is the same. A screen can also draw text that no
  label wrote (a placeholder, the status bar's time), which the compiler does not
  see; if that makes a second match, the edge is not drawn, and the anchor table
  says why. (Amended: this was left to be settled by building it, which the
  first flow page did.)

### ADR-008: A registry entry documents itself, and its defaults are filled at render

**Status:** Accepted

**Context:** docs-gen prints the vocabulary for an author, and two things it needs
were not in the registry. What a type is for had no field: `doc` was planned and no
entry had one. A prop's default lived in `render`, as a `??` fallback, so the
reference could state it only by repeating it in prose, which drifts. Defaults also
come in three kinds: a value (`text size:` is `md`), a behaviour that is not a value
(an unwritten `image w:` fills its container, an unwritten `gap:` leaves spacing to
the stylesheet), and a label's (a bare `button` draws "Button"). ADR-003 had let the
validator fill defaults, but the validator as built only reads the tree. And reading
a first generated page showed one gap a schema cannot fill: a label means a
different thing on each type (drawn text on `tab`, a node's name on `to`), and the
bare words "Label: required" say neither. Nor did the page show how anything is
written: that a flag is a bare word, where a label goes beside `to`'s `label:` prop,
or that `span:` is written on a child of `columns` rather than on `columns`.

**Decision:** Every entry carries `doc`, every prop carries `doc`, and an entry that
takes a label carries `labelDoc`, what its label is. A prop's value default is
`default:` in its schema, and an optional label's is `labelDefault`; the renderer
fills both into the node before `render` sees it, and a granted child prop's into
its `style`. A default that is a behaviour is `unset:`, a short phrase only docs-gen
reads. A flag needs neither, since unwritten it is off. Prose written once is
printed once: a shared prop set and the state flags under their own headings, and
the icon names from the tables in `components/icons.js`. docs-gen checks what
it prints: a missing `doc` or `labelDoc`, or a non-flag prop with neither `default:`
nor `unset:`, is an error; a backticked bare word in any doc must name a type, prop,
flag or enum value, and an `#anchor` link must name a heading on the page.

How a type is written is shown three ways. Each entry opens with a synopsis
docs-gen derives from its schema (`tab "<label>" [icon:<text>] [active]`), and the
synopsis alone says whether it takes a label and which children it takes
(`[{ stage … }]`); below it, the label line says only what the label is and what an
unwritten one stands for. An entry whose use needs context carries an `example`, a
whole document that docs-gen checks compiles and uses the entry. And the grammar
no entry can describe (a node's shape, quoting, comments, `x:`, the synopsis
notation) is one hand-written section in `docs-gen.js`, whose prose and examples are
checked like an entry's. `architecture.md` §3 records the entry shape.

**Alternatives considered:**
- *The validator fills defaults*, as ADR-003 allowed. Rejected: validation would
  start changing the tree it checks, and every later reader would see filled values
  it cannot tell from written ones, for no gain over filling at the one stage that
  draws them.
- *`default:` is printed by docs-gen and `render` keeps its fallback* - no code
  moves. Rejected: two copies of every default, which is the drift the field exists
  to remove.
- *Each `render` reads its default from its own entry's schema.* Rejected: an entry
  refers back to itself, which none does, and every new entry must remember to.
- *`default:` holds either a value or a description of a behaviour.* Rejected: the
  renderer could not tell which to fill.
- *A label's meaning stated only in the entry's `doc`, or the word renamed in the
  reference.* Rejected: nothing makes every entry say it, and a renamed heading still
  does not say what the label is. Renaming `to`'s `label:` prop, which shares the
  word, is a language change outside this decision.
- *Icon names as an enum.* Rejected: a name is content for the reader of the
  source, and the wireframe draws an unknown name as a placeholder by design.
  Listing them would reject meaningful names to protect a drawing detail.
- *Where a type goes, generated from its parents' `children` lists.* Rejected: it is
  guidance rather than a rule (a `tab` is valid in a plain `row`), and a parent that
  takes any children names none. It stays in prose, which the name check keeps from
  going stale.
- *No examples, the grammar section alone.* Rejected: the label beside `to`'s
  `label:` prop and a child prop's place are shown by a use and only described by
  prose.
- *An example on every entry.* Rejected: on `text` or `button` it repeats the
  synopsis, and a required one would be written to fill the field.
- *Examples quoted from the acceptance files.* Rejected: picking the smallest useful
  subtree around a use is the hard part, and a type no target uses gets none.
- *An example as a fragment docs-gen wraps in a document.* Rejected for flows: a
  `to` resolves only against screens holding the control its `from:` names, so
  docs-gen would invent them. A whole document is longer and checks the real thing.
- *The synopsis beside a label line and a children line that both say whether.*
  Rejected: each fact printed twice. Trimming the synopsis instead loses where the
  label goes, its main use; trimming only the lines it covers fully leaves a
  children line on some entries and not others.

**Consequences:**
- (+) Each default has one copy, which the renderer and the reference both read,
  and the reference's default column has no hole.
- (+) A renamed or removed type, prop or heading breaks docs-gen instead of leaving
  a doc that names it.
- (+) Every entry shows how it is written at no upkeep, and no example can go stale.
- (−) `render` sees a node whose props include defaults, so it cannot tell a written
  `size:md` from an unwritten one. No entry needs to.
- (−) A CSS keyword backticked in a doc must be hyphenated (`flex-end`) or happen to
  be a word of the language; `baseline` was dropped from `align:`'s examples to pass.
- (−) The flow page reads its nodes' props directly, not through the renderer, so a
  `default:` added to the flow vocabulary must be filled there too. None has one.
- (−) docs-gen reads `components/icons.js` for the icon tables, a second source
  beside the two vocabularies.
- (−) Which entries carry an example is judgment, so a gap goes unnoticed; a missing
  example leaves the page short, not wrong.
- (−) A flow example is a whole document, screens included (18 lines for `to`).
- (−) A synopsis spells out shared props in full, and a type taking a long list of
  child types would have a long synopsis. None takes more than three.
- (−) The syntax section is hand-written: its names and examples are checked, its
  account of the grammar is not.
