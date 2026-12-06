# cyanotype Architecture

The design of the wireframe DSL, its component vocabulary, and the pipeline that
turns source text into rendered HTML. This is the DSL's source of truth for
*intent*; the code is the source of truth for *what exists today*. Where the two
disagree, the code wins and this doc is stale - fix it.

## 1. The problem this architecture solves

The toolchain works, but the DSL's **vocabulary has no single home**:

- Valid element *types* are implied by the `emitters` table in `renderer.js`.
- Valid *props* are implied by `containerStyle` and each emitter's body.
- The parser knows *neither* - it accepts any word as a type and any `k:v` as a
  prop. `screan "X"` or `button color:hotpink` parse happily and only surface
  (as a thrown "Unknown node type") at render time, with no line number.

So the same fact - "a `button` has a `variant` prop and takes no children" - is
nowhere stated once. Adding a component means editing the renderer and hoping the
parser/docs keep up. There is no validation layer and no author documentation.

**The fix (ADR-001):** a central **component registry** is the single source of
truth for the vocabulary. Parser stays syntax-only; the validator and renderer
both *read* the registry; author docs are *generated* from it. Adding a component
becomes one registry entry.

## 2. Conceptual model: the component taxonomy

These five roles are the **Layer-1 (screen)** vocabulary. Layer 2 adds a small
orthogonal set of flow constructs (`flow`, `stage`, `step`, `decision`, `terminal`,
`note`, edges) that do not participate in these roles - see ADR-004 and
`component-scope.md` §4.

A wireframe is a tree of **components**. Every component shares one shape
(`{ type, label, props, children }` - the AST node) but plays one of a few
**roles**, borrowed from how UX practice groups UI elements. The role determines
the nesting rules the validator enforces.

```mermaid
classDiagram
    class Component {
        +string type
        +string label
        +Props props
        +Component[] children
    }
    class Screen {
        role: root
        holds exactly one layout child
    }
    class Container {
        role: layout
        holds children
    }
    class Control {
        role: interactive leaf
        no children
    }
    class Display {
        role: static leaf
        no children
    }
    class Composite {
        role: pre-grouped pattern
        fixed internal structure
    }

    Component <|-- Screen
    Component <|-- Container
    Component <|-- Control
    Component <|-- Display
    Component <|-- Composite
    Screen o-- Container : contains
    Container o-- Component : contains many
    Composite o-- Component : contains (constrained)
```

Note this is a *conceptual* hierarchy, not a class hierarchy in code (ADR-002):
each role is expressed as fields on a registry entry (`children: true|false`,
`role: 'container'`), not as a JS subclass. The diagram documents intent; the
registry is the implementation.

### The five roles

| Role | Nesting | Carries a label | Maps to (real UI) |
|---|---|---|---|
| **Screen** | one layout child | required | a viewport / page / frame |
| **Container** | many children | none | flex/stack layout regions |
| **Control** | leaf (no children) | optional | interactive form elements |
| **Display** | leaf | usually required | static content |
| **Composite** | fixed internal shape | varies | reusable patterns |

Which *types* fill each role is not listed here. `component-scope.md` §3 owns the
Layer-1 inventory, entry by entry, each traced to the reference corpus that
justifies it; the registry is where those entries become code. A second list here
would be a second place to update and the first to go stale.

**Why roles at all?** They give the validator its rules for free (a `Control`
with children is an error; a `Container` with a `label` is probably a mistake) and
they give authors a mental model. This is the UX *chunking* principle applied to
the language itself: five understandable groups instead of one flat list of 20+
tags.

**The `Composite` role carries more weight than first planned.** It was originally
scoped to one type (`field`), on the theory that pre-grouped patterns are a
convenience. The corpus says otherwise: bars, list rows, tables, and tiles repeat
across nearly every reference, and hand-assembling them from rows and columns is
where authoring a wireframe in text becomes verbose enough to lose to a drawing
tool. `component-scope.md` §3.4 promotes a composite whenever two
independent references show it.

## 3. Pipeline architecture

Four stages, one stable data contract (the AST) between the front and back halves.
The registry is a shared dependency of validate + render + docs, but *not* of the
parser - that separation is what keeps the syntax layer swappable (it already
survived the indentation→brace change untouched).

```mermaid
flowchart LR
    src[".ui source"] --> P["parse\n(syntax only)"]
    P --> ast1(["AST\n{type,label,props,children}"])
    ast1 --> V["validate\n(reads registry)"]
    V -->|errors| E["author errors\nwith line numbers"]
    V --> ast2(["validated AST"])
    ast2 --> R["render\n(reads registry.render)"]
    FID["fidelity stop\nwire / lofi / mid"] -.selects stylesheet.-> R
    R --> html["standalone HTML"]

    REG[("component registry\nSINGLE SOURCE OF TRUTH")]
    REG -.reads.-> V
    REG -.reads.-> R
    REG -.generates.-> DOCS["author docs\n(generated)"]

    style REG fill:#3355dd,color:#fff
    style ast1 fill:#eef
    style ast2 fill:#eef
```

### Stage responsibilities

| Stage | Input → Output | Knows about | Does NOT know about |
|---|---|---|---|
| **parse** | text → AST | brace grammar, tokens, the `x:` repeat count | component types, props, semantics |
| **validate** | AST → AST + diagnostics | registry (types, prop schemas, nesting) | HTML, CSS |
| **render** | AST + fidelity stop → HTML | registry (`.render` per type), styling | grammar, source text |
| **docs-gen** | registry → markdown | registry | source text, HTML output |

The parser's ignorance of the vocabulary is deliberate, not an oversight: it means
you can add a component or rename a prop without touching parsing, and you can swap
the surface syntax without touching the vocabulary. Each half has exactly one
reason to change.

**The `x:` repeat count is the one grammar-level addition** (`component-scope.md`
§3.5 - `card x:8 { … }`, "render this subtree N times"). It belongs to the parser
without breaking that ignorance, because it is syntax that applies to *any* node
and names no component. It is not a loop over data; there is no data. It survives
into the AST as the node's `repeat` field and expands at render. Expanding during
parse would keep every later stage unaware of it, but would cost the validator its
ability to report "8 identical cards" as one diagnostic rather than eight, and would
inflate the tree the renderer walks. The field is ADR-003's second sanctioned
addition.

**Fidelity is an argument to the render stage, never an AST field** - a stop
(`wire`/`lofi`/`mid`) selects a stylesheet, so one source renders at any fidelity.
See §6 and `component-scope.md` §5.

### The registry entry (the load-bearing type)

Every component is one entry. This is the shape the whole architecture pivots on:

```js
// components/registry.js  (illustrative - not yet implemented)
button: {
  role: 'control',
  label: 'optional',              // 'required' | 'optional' | 'none'
  children: false,                // false = leaf; true = any; ['row'] = only these
  props: {
    variant: { enum: ['default', 'primary'], default: 'default' },
    disabled: { type: 'flag' },
  },
  render: (node, kids, ctx) =>    // ctx carries esc(), style helpers
    `<button class="btn btn-${node.props.variant}">${ctx.esc(node.label)}</button>`,
  doc: 'A clickable action. Primary variant for the main action on a screen.',
}
```

- `role` + `children` + `label` → the validator's structural rules.
- `props` → per-prop validation (unknown prop caught; enum checked; defaults filled).
- `render` → what the renderer calls (replaces today's `emitters` table entry).
- `doc` → the prose that docs-gen emits.
- `childProps` (optional) → props the entry grants its *direct children*, whatever
  their type: `columns` grants `span:`, `screen` grants `anchor:`. The validator
  checks a node's props against its own entry and its parent's grant. A granted
  prop's optional `style(value)` is applied by the renderer to a wrapper around the
  child, because `render(node, kids, ctx)` cannot see a parent. This keeps both
  `render` and `ctx` parent-blind: positional rules live either in the stylesheet
  or in the parent's grant.

- `layer` (optional) → `'overlay'` marks a type drawn over its siblings rather than
  among them (`toast`). The renderer gathers a screen's overlay children into one
  layer after the rest, so the type places itself without the screen knowing it.
  Written deeper, an overlay type is drawn in place.

`children` is also allowed a number, the most children the type takes (`field`
takes one).

`ctx` carries one value that differs between nodes: `copy`, which copy of its `x:`
subtrees a node is drawn in (0 outside any). A `varies` leaf draws a different
example value in each copy, and neither the stylesheet nor a parent's grant can tell
it which copy it is, so this is the one place `ctx` widened. It still carries nothing
about the parent.

**Inline styles carry only what the author wrote or the content requires.** A
`gap:`, a `span:`, an `anchor:` position or a ring's fill percentage is inline
because it belongs to that node and no stop may change it. Anything a stop could draw
differently, such as the type size a `size:` class stands for or a chart's series
shades, is emitted as a class or a CSS variable that each stop's stylesheet defines,
since an inline value would win over any stylesheet. This is what lets a stop be a
stylesheet and nothing more: `render` never sees the stop, and a screen's markup is
the same at every stop. Where a stop needs markup that CSS cannot reach, that one
entry is given the stop as a named exception, recorded here, as `copy` was for
`varies`. ADR-005 records the alternatives and why they lost.

One entry feeds validation, rendering, and documentation.

**Two demands the corpus places on this shape:**

*Props that exclude each other.* `screen` takes `frame:` (a device preset) or
`size:` (explicit dimensions), never both - `component-scope.md` §3.0. A `props`
map of independent schemas cannot say that. Either an entry grows a
`conflicts: [['frame','size']]` field, or such rules live as hand-written checks in
the validator. Prefer the declarative field only if a second component needs it;
one instance does not justify a mini-language. Unresolved.

*Flags shared across types.* `selected`, `checked`, `active`, `open`, and
`disabled` (`component-scope.md` §3.6) apply to whole groups of components rather
than to one each. Declaring them per entry repeats them; hoisting them to the role
grants them where they make no sense (`open` on a `button`). Settled as a named set a
component opts into (`flags: ['checked']`), which keeps both the declaration and the
grant explicit.

## 4. Target module layout

```
src/
  parser.js            # unchanged: text -> AST (syntax only)
  validate.js          # NEW: AST + registry -> diagnostics; fills defaults
  renderer.js          # SLIMMED: walks AST, delegates per-node to registry.render
  cli.js               # wires parse -> validate -> render; prints diagnostics
  components/
    registry.js        # NEW: the vocabulary. one entry per component.
    style.js           # NEW: shared style helpers (containerStyle, SIZE_TO_FONT, esc) and the stylesheet geometry other code reads
    theme.css.js       # NEW: the wireframe stylesheet (moved out of renderer)
  docs-gen.js          # NEW: registry -> docs/dsl-reference.md
docs/
  engineering/
    architecture.md      # this file
    component-scope.md   # what the DSL must express, traced to the corpus
    build-plan.md        # what gets built in what order, and why that order
  references/            # the reference corpus
  dsl-reference.md       # GENERATED - do not hand-edit
examples/*.ui
```

Layer 2 is absent from this layout on purpose. Its flow graph, grid placement, and
arrow routing are a distinct back half that consumes rendered screens as opaque
boxes, and its module boundaries should be drawn when Layer 1 is done.

Each new file above exists because a stage needs it; `style.js`/`theme.css.js`
just relocate code that already lives (tangled) inside `renderer.js`.

## 5. Architecture Decision Records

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
§2 looks like inheritance, but the behavior that varies is a single `render`
function per type.

**Decision:** Express each component as a plain object with a `role` field and a
`render` closure. Roles are data, not classes. The `Component`/`Container`/… boxes
in §2 are documentation of intent only.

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
unwritten), which is syntax the parser reads and the renderer expands (§3).

### ADR-004: Screen-flow diagrams as a second layer over the screen layer

**Status:** Accepted

**Context:** The reference corpus contains two genres - screen wireframes and
screen-flow diagrams - and in the flow diagrams *every graph node is a wireframe*
(see `component-scope.md` §1). General diagram languages (Mermaid, PlantUML, D2) are
awkward at both genres for one reason: they offer a graph whose node content is a
string, not a component tree.

**Decision:** Two layers with a strict one-way dependency. **Layer 1 (screen)** is a
tree of components - the vocabulary in §2. **Layer 2 (flow)** is a graph whose nodes
*reference* Layer-1 screens by name, plus decision/terminal nodes, labeled edges,
stages, and notes. Flow references screens; **a screen never knows it is in a flow.**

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
What may be addressed is a separate question, settled in `component-scope.md` §4:
containers, not arbitrary leaves.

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
- (−) Layer 2 needs a positioning model, which the box model does not supply (see §7).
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
CSS variable, defined by each stop's stylesheet (§3). An entry whose markup, not
only its look, must differ at a stop is given the stop as a named exception, recorded
in §3.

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
- (−) The markup changes once, as the two inline kinds become a class and CSS
  variables (`examples/login.ui` among it).
- (−) A stop that needs different markup pays for a named exception, which is the
  first alternative above for that entry alone. If exceptions multiply, this
  decision is revisited rather than extended entry by entry.

## 6. Non-goals (explicit scope boundaries)

Recording these so they aren't silently designed-in later:

- **No motion / interaction / animation** - static wireframes only. Layer-2 edges denote navigation, not animation.
- **No per-element visual control** - no `color`/`font`/`padding`/`margin` props on
  individual elements. An element says what it *is*; the renderer decides how it
  looks. Admitting these makes the DSL a worse CSS.
- **Styling is a fidelity knob, not vocabulary** - a fixed set of fidelity stops
  (`wire`/`lofi`/`mid`) selects a stylesheet at the render stage; fidelity never
  reaches the AST. The registry's `render` returning class names, never a value a
  stop would change (§3), is what makes this work. There is no high-fidelity stop -
  see `component-scope.md` §5.
- **Not a general-purpose flowchart language** - screen-flows only; no swimlanes,
  system boundaries, or data stores (ADR-004).
- **No responsive breakpoints** in v1 - a screen is one fixed width. Because
  rendering targets flexbox, adding breakpoints later is a stylesheet concern, not
  an AST concern; deferred deliberately, not blocked.
- **No live editor / watch mode** - out of scope for the language architecture.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Registry `render` closures grow into tangled HTML-in-JS again | Keep shared markup/style helpers in `style.js`; a registry entry should be a few lines, not a template engine. |
| Validator and renderer read the registry differently and diverge | Single import, single shape; a smoke test compiles every example *through validate* so the two agree on every shipped component. |
| Generated docs drift from code | docs-gen runs in the smoke test; a stale `dsl-reference.md` fails CI. Header says GENERATED. |
| Scope creep into theming/responsive/motion | §6 is the contract; new scope needs a new ADR. |
| Vocabulary grows by anecdote - every new reference adds types until the registry is a UI-kit catalogue | `component-scope.md`'s two-sighting rule: a construct enters only when two *independent* references show it. It is what keeps the inventory falsifiable rather than a matter of taste, and it has already been applied retrospectively. |
| **Layer-2 positioning has no box-model answer.** Arrows between arbitrary boxes need absolute positions and routed paths - the one genuinely new engineering problem in ADR-004. | v1 uses an **author-placed grid**: the author declares stages and rows, the renderer places screens and routes orthogonal arrows. Deterministic, no layout engine, and it matches the corpus - all three flow references are built on a visible column grid. Auto-layout is deferred, not assumed. |
| The registry and Layer-2 routing are independent unknowns, and building them together entangles them - a `flow` entry in the registry, a `render` closure on a `step` - which is ADR-004's leak arriving through the build order rather than through the language. | Keep them in separate files with no import between them: routing work consumes *rendered* screen output only. That separation doubles as the test of ADR-004's opacity claim - see `build-plan.md` §3.1. |
```
