# cyanotype Architecture

The design of the wireframe DSL, its component vocabulary, and the pipeline that
turns source text into rendered HTML. This is the DSL's source of truth for
*intent*; the code is the source of truth for *what exists today*. Where the two
disagree, the code wins and this doc is stale - fix it.

## 1. The problem this architecture solves

The first toolchain worked, but the DSL's **vocabulary had no single home**:

- Valid element *types* were implied by the `emitters` table in `renderer.js`.
- Valid *props* were implied by `containerStyle` and each emitter's body.
- The parser knew *neither* - it accepted any word as a type and any `k:v` as a
  prop. `screan "X"` or `button color:hotpink` parsed happily and only surfaced
  (as a thrown "Unknown node type") at render time, with no line number.

So the same fact - "a `button` has a `variant` prop and takes no children" - was
nowhere stated once. Adding a component meant editing the renderer and hoping the
parser/docs kept up. There was no validation layer and no author documentation.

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
| **docs-gen** | registry → markdown | registry, flow vocabulary, icon tables | source text, HTML output |

A diagnostic is an error, which stops the compile, or a warning, which is printed with
its line and does not.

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
inflate the tree the renderer walks. The field is one of ADR-003's sanctioned
additions.

**Fidelity is an argument to the render stage, never an AST field** - a stop
(`wire`/`lofi`/`mid`) selects a stylesheet, so one source renders at any fidelity.
See §6 and `component-scope.md` §5. A view, the one flow or screen to draw, is the
same kind of argument: `compile.js` picks that part of the validated tree
(`src/view.js`) and hands it to render, which never knows it was picked.

### The registry entry (the load-bearing type)

Every component is one entry. This is the shape the whole architecture pivots on:

```js
// components/registry.js, simplified
button: {
  role: 'control',
  doc: 'An action the user takes, such as submitting a form. Use `link` for ...',
  label: 'optional',              // 'required' | 'optional' | 'none'
  labelDoc: 'The text on the button.',
  labelDefault: 'Button',
  children: false,                // false = leaf; true = any; ['row'] = only these
  props: {
    variant: {
      enum: ['default', 'primary'],
      default: 'default',
      doc: '`primary` marks the main action on a screen.',
    },
  },
  render: (node, kids, ctx) =>    // ctx carries esc(), style helpers
    `<button class="btn btn-${node.props.variant}">${ctx.esc(node.label)}</button>`,
}
```

- `role` + `children` + `label` → the validator's structural rules.
- `props` → per-prop validation (unknown prop caught; enum checked).
- `render` → what the renderer calls to draw a node.
- `doc` → the prose that docs-gen emits: what the type is for, and when to choose it
  over its neighbour. Every prop carries a `doc` too, and an entry that takes a label
  carries `labelDoc`, what its label is, because a label is drawn text on one type
  and a node's name on another.
- `default:` (on a prop) and `labelDefault` → what an unwritten prop or optional label
  stands for, when that is a value. The renderer fills both into the node before
  `render` sees it, and a child prop's into its `style`, so no `render` repeats a
  default. Where it is a behaviour rather than a value (an unwritten `image w:` fills
  its container), the prop says so in `unset:`, a phrase only docs-gen reads. A flag
  needs neither: unwritten, it is off. ADR-008 records why defaults are filled here
  and not by the validator.
- `childProps` (optional) → props the entry grants its *direct children*, whatever
  their type: `columns`, `column` and `sidebar` grant `span:`, `screen` grants `anchor:`. The validator
  checks a node's props against its own entry and its parent's grant. A granted
  prop's optional `style(value)` is applied by the renderer to a wrapper around the
  child, because `render(node, kids, ctx)` cannot see a parent. This keeps both
  `render` and `ctx` parent-blind: positional rules live either in the stylesheet
  or in the parent's grant. A button in a `fill` row narrows its padding by the
  stylesheet's `.stack-fill > .btn`, not by `button` learning its parent.

- `example` (optional) → a whole document using the type, for an entry whose use
  needs context to show (`span:` on a child of `columns`, `to` between two screens).
  docs-gen prints it and checks it compiles.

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

`row fill` with `justify:` is not a second instance. A filled row's children divide
it evenly, which leaves `justify:` nothing to distribute, but the two props do not
contradict each other:

- `fill` hides `justify:`'s effect only while every child is flex-sized. A row holding
  a fixed-width child has free space again, and `justify:` acts on it, so a warning
  would fire on a correct wireframe.
- `frame:` and `size:` set one thing to two values; `fill` subsumes `justify:`.
  Encoding both would need a second kind of rule, two fields or two hand-written
  checks, to catch a redundancy rather than an error: the template-engine drift §7
  names as the first risk.
- The author sees evenly divided children instead of right-aligned ones in the render
  they were going to look at anyway.

If a later type gives `fill` a genuine contradiction, that is the sighting that
reopens this.

*Flags shared across types.* `selected`, `checked`, `active`, `open`, and
`disabled` (`component-scope.md` §3.6) apply to whole groups of components rather
than to one each. Declaring them per entry repeats them; hoisting them to the role
grants them where they make no sense (`open` on a `button`). Settled as a named set a
component opts into (`flags: ['checked']`), which keeps both the declaration and the
grant explicit. Each flag is declared once, with its `doc`, in the registry's
`STATE_FLAGS`.

**docs-gen checks what it prints.** A missing `doc` or `labelDoc`, or a prop other
than a flag with neither `default:` nor `unset:`, is an error. So is a backticked bare
word in any doc that names no type, prop, flag or enum value, and an `#anchor` link to
no heading on the page: a rename then breaks the generator instead of leaving prose
that names what is gone. So is an `example`, or one in the hand-written syntax
section, that does not compile or does not use what it illustrates. Each entry's
synopsis is derived from its schema and is the only place the page says whether the
entry takes a label and which children it takes. A shared prop set, the state flags
and the icon names (`components/icons.js`'s tables) are each printed once, under
their own heading, and referred to from the entries that use them.

## 4. Module layout

```
src/
  parser.js            # text -> AST (syntax only)
  validate.js          # AST + vocabulary -> diagnostics; never changes the tree
  renderer.js          # walks the AST, fills defaults, calls each entry's render
  format.js            # source text -> the same source, indented or minified
  view.js              # the one flow or screen to draw, when not the whole file
  cli.js               # wires parse -> validate -> render, or hands a flow file to flow/; prints diagnostics
  components/
    registry.js        # the vocabulary: one entry per component
    style.js           # shared style helpers (containerStyle, SIZE_TO_FONT, esc), the stylesheet geometry other code reads
    icons.js           # the icon drawings: those every stop draws, and those a stop shows or replaces with a placeholder
    theme.css.js       # the stylesheet of each fidelity stop (STOPS)
  docs-gen.js          # registry + flow vocabulary -> docs/dsl-reference.md; --check compares
  schema-text.js       # how a type's synopsis and props are worded, for docs-gen and the playground
  flow/                # Layer 2: a file holding a flow -> one flow page
    vocabulary.js      # its node types, in the registry's shape
    validate.js        # checks screens and flows, then resolves every name a flow uses
    page.js            # the screens on the grid, the edge list, the empty anchor table
    draw.js            # the page's script: measures the anchors, draws the edges
playground/            # the browser playground (The playground, below)
docs/
  engineering/
    architecture.md      # this file
    architecture-decisions.md  # the ADRs in full
    component-scope.md   # what the DSL must express, traced to the corpus
    deferred-features.md # features considered and left for later
  references/            # the reference corpus
  dsl-reference.md       # GENERATED - do not hand-edit
examples/*.ui
```

Layer 2 reaches Layer 1 through three public names and nothing else: `validate()`,
which checks a flow's nodes against Layer 2's vocabulary as it checks a screen
against the registry; `renderScreen()`, a screen's markup as it renders alone; and
the stops' stylesheets. A flow page holds each screen's markup unchanged, inside a
cell that is the flow's own markup.

### The playground

`playground/` is a browser page that compiles source as it is typed, so someone can
try the language before installing it, and an author can share a source as a link.
It is a tool on top of the pipeline, not part of it: it calls `src/compile.js`, as
`src/cli.js` does, which returns `{ html, diagnostics, ast }`, with `html` null whenever the CLI would refuse to render
and `ast` null only when the source does not parse.
The smoke test holds its output to the CLI's byte for byte. Out of its scope:
direct manipulation of the preview, PNG or SVG export (the browser's own screenshot
and print cover it), accounts, server-side saving, and collaboration.

- **Same repo.** The playground must track the language exactly. A separate repo
  would pin some older version of the core and need a second step on every
  language change, and here `npm test` catches a core change that breaks the
  playground. The `files` list in `package.json` keeps it out of the installed
  package. Split it out with `git subtree split --prefix=playground` if it ever
  grows its own dependency tree or its own contributors.
- **Built in CI, not committed.** The bundle is generated from `src/`, so a committed
  copy could drift from it. `scripts/build-playground.mjs` writes to
  `build/playground/`, which is git-ignored.
- **No bundler dependency.** `src/` is CommonJS with no dependencies, so the build
  script wraps each module in a function behind a small `require` shim. The shim
  resolves a path with or without `.js`, since `theme.css.js` is required as
  `./components/theme.css`.
- **A plain `<textarea>` editor.** No highlighting, no dependencies. The rest of the
  page reads only the editor's text and caret, so a code editor can replace it
  (`deferred-features.md`).
- **A divider the reader drags** between the editor and the tabbed area under it, a
  WAI-ARIA window splitter that the arrow keys, Home and End also move. Its value is
  the editor's share of the height the two split, not of the whole pane, so its
  15% to 85% limits leave each side room on any window. It is not saved across
  reloads.
- **The Structure tab teaches the language from the source.** It shares the tabbed
  area with the diagnostics and the graph, and opens first; the Problems tab counts
  the diagnostics, in red when any is an error, so none is missed. It holds:
  - an outline of the latest source that parsed, which jumps to a node's line and
    keeps a long block's extent visible. The node at the caret is highlighted, with
    the path down to it above the outline. A source that does not parse leaves the
    last outline in place, dimmed, as the preview is. The outline is fresher than the
    preview, since a source that parses but fails validation still redraws it, so no
    manual render button is needed: a compile takes milliseconds.
  - what the type at the caret is and takes, worded by `src/schema-text.js` as the
    reference words it, so the two cannot drift; each prop this node writes is
    marked with its value. The type is the first word of the caret's line, so it is
    described while the source does not parse, looked up in either vocabulary since
    no type name is in both. It includes the props a node takes from its parent
    (`span:` in a `columns`), which reading the child's own entry cannot reveal.

  It follows the caret, not the pointer: a caret moved by keyboard counts, and
  touch has no hover. The caret's node is the innermost block its line falls in,
  found from each node's `line` and `end`. Where several nodes start on one line,
  the outermost is chosen, as tokens carry no column.
- **The Graph tab draws each flow as a pure graph**: its steps, decisions and
  terminals as small boxes, its `to`s as edges, with none of the screens the preview
  draws. It reads a flow through `flowGraph` (`src/flow/validate.js`), which the
  validator also resolves names with, and places the boxes with the flow page's own
  `placeNodes`, so the graph, the validator and the preview agree on what the nodes
  are and where they sit. It is built with the outline from the same parse, so it is
  dimmed while the source does not parse, still drawn when the source fails
  validation, and marks the node at the caret; a box jumps to its node's line. A
  `to` that names no node is a red stub under its node. Every flow in the file is
  drawn, one block each. It is a tab of its own rather than a pane beside the outline,
  since the editor column is about 500px wide however the divider is set, and its
  nodes are boxes rather than circles, which fit more labels in that width.

  The edges are routed in the browser from where the boxes land, as `src/flow/draw.js`
  routes the flow page's. Its helpers are copied rather than shared, since `page.js`
  inlines `drawFlows` into each page with `toString()`. An edge into an earlier
  column leaves by its node's left side, as on the flow page, but runs straight
  behind the boxes of any columns between, which the flow page's passes under. A
  hidden panel measures as zero, so a graph built while the tab is hidden is routed
  when the tab opens. A layout library would route better but bring a dependency
  tree, which belongs outside this repo (`deferred-features.md`).
- **The preview is an `<iframe srcdoc>`.** The compiled output is a complete HTML
  document with its own stylesheet, and a flow page runs `drawFlows` on load. An
  iframe keeps that stylesheet off the playground's own page and lets the edges
  draw exactly as they do in a compiled file.
- **The Show menu picks a view** (§3), listing the flows and screens of the latest source
  that parsed. It is hidden when there is nothing to choose between. Renaming the shown
  screen in the editor keeps it shown, and removing it goes back to the whole file. A
  share link ends in the view when there is one.
- **Hosted on GitHub Pages**, deployed by `.github/workflows/playground.yml` after
  `npm test` passes. Any static host would do; Pages needs no account beyond the one
  the repo already has.

## 5. Architecture Decision Records

Recorded in `architecture-decisions.md`, with each decision's context, alternatives
and consequences.

| ADR | Decision | Status |
|---|---|---|
| ADR-001 | Central component registry as single source of truth | Accepted |
| ADR-002 | Data-driven registry, not an OOP class hierarchy | Accepted |
| ADR-003 | AST node shape is the frozen contract | Accepted |
| ADR-004 | Screen-flow diagrams as a second layer over the screen layer | Accepted |
| ADR-005 | A fidelity stop is a stylesheet, and the markup never changes with it | Accepted |
| ADR-006 | An edge names a control by its label, or a region by its name | Accepted |
| ADR-007 | Layer 2 measures anchors in the browser, when the flow page loads | Accepted |
| ADR-008 | A registry entry documents itself, and its defaults are filled at render | Accepted |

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
- **No live editor / watch mode in the language architecture** - no stage holds
  editor state or exists for an editor. The browser playground is a separate tool
  on top of the pipeline (§4, The playground).

## 7. Risks

| Risk | Mitigation |
|---|---|
| Registry `render` closures grow into tangled HTML-in-JS again | Keep shared markup/style helpers in `style.js`; a registry entry should be a few lines, not a template engine. |
| Validator and renderer read the registry differently and diverge | Single import, single shape; a smoke test compiles every example *through validate* so the two agree on every shipped component. |
| Generated docs drift from code | `node src/docs-gen.js --check` fails on a stale `dsl-reference.md`, and the smoke test runs it. Header says GENERATED. |
| Scope creep into theming/responsive/motion | §6 is the contract; new scope needs a new ADR. |
| Vocabulary grows by anecdote - every new reference adds types until the registry is a UI-kit catalogue | `component-scope.md`'s two-sighting rule: a construct enters only when two *independent* references show it. It is what keeps the inventory falsifiable rather than a matter of taste, and it has already been applied retrospectively. |
| **Layer-2 positioning has no box-model answer.** Arrows between arbitrary boxes need absolute positions and routed paths - the one genuinely new engineering problem in ADR-004. | v1 uses an **author-placed grid**: the author declares stages and rows, the renderer places screens and routes orthogonal arrows. Deterministic, no layout engine, and it matches the corpus - all three flow references are built on a visible column grid. Auto-layout is deferred, not assumed. |
| The registry and Layer-2 routing are independent unknowns, and building them together entangles them - a `flow` entry in the registry, a `render` closure on a `step` - which is ADR-004's leak arriving through the build order rather than through the language. | Keep them in separate files with no import between them: routing work consumes *rendered* screen output only. That separation doubles as the test of ADR-004's opacity claim. |
```
