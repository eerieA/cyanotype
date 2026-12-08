# Build plan

The **sequencing** document: what gets built in what order, why that order, and
what counts as done for each step. `architecture.md` owns how the toolchain is
designed; `component-scope.md` owns what the language has to express; this file
owns the order the two get realised in.

Both of those documents describe a finished system, and a finished system does
not say which of its parts to build first when several are unbuilt at once.

## 1. The ordering principle

**Build the work whose outcome is unknown before the work whose outcome is
specified.**

The design as it stands contains two very different kinds of unbuilt work. The
component registry, the validator, and the Layer-1 vocabulary are *specified*:
`architecture.md` §3 gives the registry entry's shape, `component-scope.md` §3
gives the inventory. Building them is labour, and the result will look close to
what the documents already say.

Layer-2 arrow routing is not like that. `architecture.md` §7 names it "the one
genuinely new engineering problem," and `component-scope.md` §6 concedes that the
box model supplies nothing for it. Nobody knows what it looks like, and one part
of ADR-004 - that Layer 2 needs only each screen's rendered size - has never been
executed.

An order that finishes all of Layer 1 before touching Layer 2 spends the whole
budget on the predictable half while the assumption underneath it stays untested.
So the unknown goes first, at the smallest scale that can still fail.

This does not reopen the sequencing in ADR-004, which is about *dependency
direction*: flow references screens, never the reverse. §3's spike honours it by
consuming rendered output and nothing else. It is only the order of *learning*
that is inverted here.

## 2. Why a prototype at all

The vocabulary in `component-scope.md` §3 is derived from the corpus under the
two-sighting rule, which asks whether the corpus shows a construct. It does not
ask whether the registry can carry it, whether the pipeline can render it, or
whether a real screen stays inside the §8 token budget. Those questions have one
answer apiece and building is how each is obtained.

The prop shapes of `table` and `chart`, and where `rating` stops, were all
unanswerable on paper; writing the source for a screen containing each settled them
(§4).

## 3. Step 1 - the spike, then the registry slice

Step 1 holds two pieces of work. They are scheduled together because both are
foundational, and kept apart because they are independent unknowns that must not
become one.

### 3.1 Keep the two halves physically separate

The registry's shape has no bearing on arrow routing, and arrow routing has no
bearing on the registry's shape. Entangling them is the failure mode this step is
arranged to avoid: a `flow` entry landing in the registry, a `step` growing a
`render` closure, and the routing prototype and the vocabulary design becoming one
thing.

That is the leak ADR-004's one-way dependency exists to prevent, arriving through
the build order rather than through the language.

So:

- The **registry slice** touches `src/components/registry.js`, `src/validate.js`,
  `src/renderer.js`. Layer 1 only. No flow constructs.
- The **routing spike** lives in its own directory, consumes the *rendered output*
  of two screens, and does not import the registry.

The second constraint is the test of ADR-004's central claim. If the spike routes
arrows knowing nothing but two bounding boxes and an element offset, the one-way
dependency is real. If it cannot, the design has a flaw, and finding it here costs
a throwaway directory.

### 3.2 The routing spike (first) - done

Built in `spike/flow-routing/`; results in its `FINDINGS.md`, which owns them. Both
were retired in §7.2 and are kept in git history.
Both questions below were answered yes, with one qualification that changed the
design: an edge originates at a *container*, not at a leaf, because a leaf's
position cannot be computed without measuring text. ADR-007 later moved the
measuring into the browser, which made every control addressable again (ADR-006),
and ADR-004's opacity wording was widened in place rather than superseded.

The scoping below is kept as written: what a spike is allowed to grow into, and
what it must leave alone.

Throwaway code, in a directory named so. Two screens and one edge between them,
anchored to an element inside the source screen.

The corpus anchor is `pet-sitting/02menu` → `03pet-sitters-list`: tapping SITTERS
in the tabbar navigates to the sitters list. It is preferred over `HealthMes`'s
"Notification" flow for one reason: **the edge originates at a tabbar item, a
control nested several levels inside the screen.** That is the addressing question
below in its hardest form, because a bounding box says nothing about where the
third of four tabbar items sits. If addressing works there it works generally.

Both screens are written at **reduced fidelity, using only the eight shipped
types**, and are throwaway alongside the spike code. `02menu`'s tabbar becomes a
`row` of `button`s and its choice cards become `box`es; the SITTERS button is
still a control nested three levels deep, so the geometry under test is intact
while the vocabulary of §3 stays unbuilt. Building these two screens properly is
step 3's job. Doing it here would pull most of §3 into throwaway code, and would
settle open prop shapes (`rating`, §7) as a side effect of a spike aimed at
something else.

`examples/login.ui` is left alone: it is the regression fixture the §3.3 registry
slice is measured against, and changing it during the port removes the baseline.

What it must answer:

- Can two screens be placed on an author-declared grid with an orthogonal arrow
  routed between them, in static HTML/CSS/SVG, with no layout engine?
- **Does `screen.element` addressing survive Layer 2 seeing screens as opaque
  boxes?** An edge originating at a specific control needs that control's
  position, and `component-scope.md` §4 requires this addressing because it is
  what a screen-flow diagram is *for*. Either the renderer emits a stable
  identifier and offset for addressable elements, or the opacity claim needs
  revising.

The second question is also carried in `component-scope.md` §7, so that it is
answered against the design rather than only against the prototype.

Explicitly out of scope for the spike: routing around obstacles, and the `stage` /
`decision` / `terminal` / `note` constructs of `component-scope.md` §4. Two boxes,
one line, one line from a control.

The findings are written up afterward, into `component-scope.md` §7 and, if
ADR-004 needs amending, a new ADR. Nothing is recorded in advance of the result.

### 3.3 The registry slice (second)

Port the eight shipped types (`screen`, `column`, `row`, `box`, `text`, `button`,
`input`, `image`) to the registry shape in `architecture.md` §3. Add no vocabulary:
the port records what the renderer already does, including the props the spike
added, and invents nothing.

The point is to prove that shape carries validation and rendering without becoming
the template engine `architecture.md` §7 lists as its first risk. Eight known types
are enough to establish that and few enough that the port stays reversible.

**`row` has six props to port, not eight types' worth of settled ones.** `fill`
shipped during the spike (§3.2, and the findings' closing section) and is part of
the vocabulary being ported, as a flag entry on `row`. It carries one instruction
for the port:

- **The filled-button padding rule stays in CSS.** `.stack-fill > .btn` narrows a
  filled button's horizontal padding, which is a rule about a `button` whose
  *parent* is a filled `row`. The `render(node, kids, ctx)` signature cannot see a
  parent, so expressing it per entry would mean either passing parent context into
  `ctx` or having `row` reach into how its children render. Both widen the contract
  to buy back something the stylesheet already does correctly. The registry owns
  the prop; the stylesheet owns the rule the prop selects.

**Done when:**

- `examples/login.ui` renders byte-identically before and after. The registry
  changes where the vocabulary lives, not what it produces.
- An unknown type (`screan "X"`) and an unknown prop (`button color:hotpink`) are
  both rejected with a line number, rather than throwing at render time or passing
  silently. This is the gap `architecture.md` §1 opens with.

The line number requires the parser to attach a source line to each node. ADR-003
sanctions this addition, and the parser already holds the value where the node is
constructed.

**`components/style.js` is pulled into this slice.** `architecture.md` §4 plans it
as one of the new modules; the slice is the moment it becomes cheap. The port has
to move `containerStyle`, `SIZE_TO_FONT` and `esc` out of `renderer.js` regardless,
because they are what `ctx` hands each entry's `render`. The spike found a second
tenant for the same file: `measure.js` hand-mirrors `TITLE_H`, `BTN_H`, `BOX_PAD`
and the line-height table from the stylesheet, and two of the four were wrong on
first write. Whatever Layer 2 eventually does about measurement, those constants
have one correct home and it is not a copy in a second file. Extracting them
alongside the helpers costs an import; extracting them later is a second pass over
the same file.

This does not pull in `theme.css.js`. The stylesheet moving out of `renderer.js` is
a separate relocation with no bearing on whether the registry entry shape works,
and the byte-identical criterion is easier to trust when the CSS has not moved.

**Containers keep `label: 'none'`.** `architecture.md` §2 grants the Container role
no label, and no container emitter reads one today - a label on a `row` is parsed
and silently dropped. The registry entry should say that, because a registry
permitting what the renderer discards is the §1 gap reintroduced from the other
side.

Anchor naming does not change this: ADR-006 has an edge quote a control's label,
so a container is never named and keeps `'none'`.

Deliberately excluded from the slice: `doc` fields and docs-gen, fidelity stops,
the `conflicts` field, and the shared-flag sets. Each answers a question eight
types do not yet ask.

**`conflicts` stays excluded, and `fill` does not change that.** The field exists
in `architecture.md` §3 for `frame:` and `size:` on `screen`, which the eight types
do not have. The spike then shipped `row fill`, and a filled row's children divide
it evenly, which leaves `justify:` nothing to distribute - so the pair looks like a
second candidate for the field, or for a validation warning. It is neither:

- **The two props do not contradict each other.** `frame:` and `size:` set one
  thing to two values. `fill` only makes `justify:`'s effect invisible, and only
  while every child is flex-sized: `.stack-fill > *` sets `flex: 1` on direct
  children, so a row holding a fixed-width child has free space again and
  `justify:` acts on it. A warning would fire on a correct wireframe.
- **Encoding it would add a second kind of rule, not a second instance of one.**
  `conflicts` expresses contradiction; this is subsumption. A registry that carries
  both needs two fields or two hand-written checks, which is the template-engine
  drift `architecture.md` §7 names as the first risk - incurred to catch a
  redundancy rather than an error.
- **The output shows it.** An author who writes `row fill justify:flex-end` sees
  evenly divided children instead of right-aligned ones, in the render they were
  going to look at anyway. The two done-criteria above cover the failures that are
  *invisible*: a crash with no line number, and a bad prop that passes silently.

Recorded here so the question is not re-opened from scratch. If a later type gives
`fill` a genuine contradiction, that is the sighting that reopens it.

## 4. Step 2 - write the acceptance screens as source

Before adding vocabulary, hand-write the `.ui` source for the acceptance
screens named in `component-scope.md` §6, as though the whole vocabulary already
existed. Nothing is built in this step.

It tests the vocabulary as designed, and produces three things at once:

- Which types a real screen actually reaches for, as opposed to which the corpus
  justifies. A type with corpus evidence but no demand in any acceptance screen
  can wait in the document without being built.
- The unresolved prop shapes, forced into the open. The `accordion` and the `chip`
  row in `ecommerce/03`, and the `rating` in `pet-sitting/03`, cannot be written
  without deciding them.
- A target file the compiler must eventually accept, which is a stricter
  specification than prose and a ready-made test.

The screens are also measured against the `component-scope.md` §8 token
budget here, while the vocabulary is still cheap to change. §8 asks for that
measurement after Layer 1 ships; an overrun found now is a scope signal that can
still act on the inventory.

## 5. Step 3 - Layer 1, until the acceptance screens compile

Add Layer-1 vocabulary until the four acceptance screens of `component-scope.md` §6
compile, ordered by what the screens demand rather than by walking
`component-scope.md` §3 top to bottom.

### 5.1 The rules a single node cannot check (first) - done

The working assumption held. Where each rule is declared, and where `x:` lives on the
node, are recorded in `architecture.md` §3 (`childProps`) and ADR-003 (`repeat`).

The registry slice checks one node at a time: an entry declares its label, props and
children, and `render(node, kids, ctx)` sees neither its parent nor its children as
nodes. The acceptance screens need rules that only hold in context:

- `anchor:` is valid only on a direct child of `screen`.
- `span:` is valid only on a direct child of `columns`.
- `varies` is valid only beneath an `x:`, at any depth.
- `x:` is not valid on a `screen`. `component-scope.md` §7 leaves this open as
  "probably an error"; it is a context rule of the same kind, so it is settled here and
  that entry closes with it.
- `table` draws its first `row` as the header.
- `x:` draws its subtree N times.

`table` ships in §5.3, so its header rule is listed for the design it forces and is
not built here. The stylesheet assumption below stays untested for it until then.

**Where `x:` lives on the node is settled first.** The parser has no notion of `x:`
yet: it reads `x:3` as an ordinary prop, `props.x = 3`, which the validator would
reject on every type. `architecture.md` §3 prefers keeping the count until render,
which needs it somewhere on the node, and ADR-003 freezes the node shape with `line` as
its one sanctioned addition. So either the count gets a field of its own and ADR-003 is
amended to sanction a second, or it stays in `props` and the validator treats `x` as a
prop every type takes, which carries a grammar-level construct in the vocabulary's
channel. Three of the rules above read the answer, so it is recorded in ADR-003 before
any of them is built.

**`columns` is pulled forward from §5.2.** With no `columns` entry the `span:` rule
rejects every `span:`, and a check that can only fail proves nothing. Only what the
rule needs comes forward: the entry, and `span:` rendered as the child's share of the
width.

**`anchor:` and `varies` validate here and render later** (§5.3, the card-phase and
ecommerce screens). Until then the renderer ignores both, which briefly reopens the gap
§3.3 closed: a prop accepted and dropped. It is accepted because each has a named step
that closes it.

`architecture.md` §3 places two unresolved demands on the entry shape. Where `x:`
expands is forced here (above). The shared-flag sets are not: four of the five state
flags appear across the four screens (all but `disabled`), but on `tab`, `chip`,
`accordion`, `checkbox` and `playingcard`, none of which exists yet. A mechanism
designed with no type to carry it is invented rather than ported, so the sets land
with their first hosts in §5.2. `conflicts` stays deferred: no acceptance screen
writes `size:`.

These are the one unknown left in otherwise specified work, which is §1's principle
again: whether the entry shape carries them or has to widen. So they go first, before
any vocabulary leans on an answer. The working assumption, kept only if the first rule
built does not break it:

- **The validator takes context and `render` does not.** The validator is already a
  tree walk, so passing it the ancestors costs a parameter. Where each rule is declared
  (on the prop, on the parent's entry, or in the validator) is what this sub-step
  decides.
- **Positional rendering stays in the stylesheet,** as the filled-button rule did
  (§3.3): a `table`'s header is a first-child rule, and a `span:` child can emit its
  own share of the width without its parent reading it (`flex: N 1 0` divides the
  row by ratio, with no sibling to sum). A rule that cannot be put there is the
  finding that widens `ctx`, recorded in `architecture.md` §3 rather than worked
  around.

The likeliest break is already known and is not built here: a `varies` leaf drawn
differently in each copy needs its copy index, which `render(node, kids, ctx)` does
not see. It is deferred to §5.3, where the first real `varies` renders, so the
assumption is tested by the rules here and broken, if at all, by a named consumer
there.

**Done when:**

- `anchor:` on a nested node, `span:` on a child of anything but `columns`, `varies`
  outside an `x:`, and `x:` on a `screen` are each rejected with a line number, and
  each passes in its valid position.
- `box x:3 { text "A" }` renders three boxes.
- `columns { box span:1  box span:2 }` renders its children at a 1:2 width ratio.
- `examples/login.ui`'s markup stays byte-identical.

### 5.2 The types two or more screens share (second) - done

Then the vocabulary at least two acceptance screens reach for: `card`, `grid`,
the rest of `columns` (§5.1 brought only `span:`), `heading`, `link`, `icon` and the
`icon:` prop, `tab` with `active`, `placeholder`, `badge`, `avatar`, `search`,
`checkbox`, `stattile`, `navbar`, `banner`, and the `size:` scale. Each is tested
against more than one screen as it lands, and every later screen adds only what is
its own.

The shared-flag sets land here with their first hosts, `tab active` and
`checkbox checked` (§5.1 says why not earlier).

### 5.3 One screen at a time (third) - done

What remains belongs to one screen each. Ordered from the fewest new rendering
problems to the most:

1. `pet-sitting/03pet-sitters-list`: `frame:` and `statusbar`, `appbar`,
   `bottomnav`, `rating`. It is also the destination of the routing spike's edge,
   so it becomes the first real screen Layer 2 can consume.
2. `ecommerce/03tea-selection-w-filter`: `accordion` with `open`, `chip` with
   `selected`, `section`, `footer`, `input variant:underline`, and the first real
   `x:` with `varies`. Rendering `varies` is where a leaf needs its copy index
   (§5.1), and where the rule for varying a numeral, which `component-scope.md` §3.5
   leaves to the render stage, gets written.
3. `qs-grill-draft/card-phase-03`: rendering `anchor:`, `toast`, `playingcard`,
   `field`. The depth order of `component-scope.md` §3.0 is first drawn here.
4. The `modern-wireframe-design` top screen: `sidebar`, `select`, `divider`,
   `listitem`, `table`, `progressbar kind:ring`, `chart`. Last, because `chart` is
   the one type whose rendering invents content.

**Done when, for each screen:**

- The acceptance file validates with no diagnostics and renders, without a line of it
  edited. The file is the specification: if it has to change, the change goes into
  `component-scope.md` first and the file follows.
- Its header comment saying the compiler does not yet accept it is removed.
- Its render is checked against the reference image at the `frame:` width.

Once all four screens are done, the `component-scope.md` §8 budget is re-measured for
any acceptance file edited during its reference check.

Across all four, `examples/login.ui`'s markup stays byte-identical. Its stylesheet
grows with the vocabulary, so the criterion §3.3 set on the whole output narrows to the
markup here.

## 6. Step 4 - the fidelity stops - done

Step 3 drew every screen with one look. `component-scope.md` §5 asks for three stops
rendered from the same source, `wire`, `lofi` and `mid`, and they come before Layer 2
for two reasons. Layer 2 draws a large flow's screens at `wire` and uses each
screen's rendered size (ADR-004), so it builds on that stop. And Layer 2 could not
start in earnest anyway: how an author names the element an edge leaves was an open
design question that blocked writing any real Layer-2 document, settled since by
ADR-006.

A stop is chosen on the command line, `--fidelity wire|lofi|mid`, defaulting to
`lofi`. If a stop built below needs something else, this line is revised.

### 6.1 What a stop can change leaves the markup (first)

**The one unknown, settled first.** A stop selects a stylesheet (`architecture.md`
§3), and as built a stylesheet cannot carry one. Entries write two kinds of value
inline that a stop should be able to change, the type size a `size:` class draws at
and the series shades of a `chart` or `progressbar`, and an inline value wins over
any stylesheet. `examples/login.ui`'s markup itself carries `font-size:12px`. Both
move out of the markup: `size:` becomes a class, and the shades become CSS variables,
which `lofi`'s stylesheet defines at today's values. `architecture.md` §3 records the
rule this follows: inline styles carry only what the author wrote or the content
requires.

Built here: that move and the CLI flag. With only `lofi` defined, every screen looks
as it does now. `examples/login.ui`'s markup changes once, by its two `font-size`
styles becoming classes, and that markup is the baseline from here on.

### 6.2 `lofi` is today's look (second)

The stylesheet Step 3 grew is declared `lofi`, and checked against
`component-scope.md` §5's `lofi` row. Where the two disagree, either the row or the
stylesheet changes; the image row already has (plain grey fills, as `ecommerce/*`
and `pet-sitting/*` draw them). What `size:` means at `lofi` is the scale already
drawn, recorded in `component-scope.md` §3.8.

### 6.3 `wire` (third)

Before `mid`, because Layer 2 needs it, and because it is the hardest test of
keeping `render` unaware of the stop: "labels become bars" may need markup that CSS
cannot reach. If it does, the entry that needs it is given the stop as a named
exception (`architecture.md` §3), and the case is recorded there. Its anchor is
`sitemap-by-ed-moss`'s node screens. Building it decides what `size:` means at `wire`.

### 6.4 `mid` (fourth)

Built on its one reference, `modern-wireframe-design` (`component-scope.md` §7
records why one). Building it decides what `size:` means at `mid`.

**First, `padded` leaves the markup.** The flag is the author's, but the 16px it
stands for is the renderer's, and it was written inline: the leak 6.1 closed for
`size:` and missed here. Left inline, `mid`'s spacing scale could not reach the
padding around a screen. It becomes a CSS variable, `--padded`, so the markup
changes by that one declaration and `examples/login.body.html` is re-taken from it.

**Done when:**

- The four acceptance screens render at all three stops, and each screen's markup is
  identical at all three, except where a named exception from 6.3 says otherwise.
- `examples/login.ui`'s markup stays byte-identical to its baseline (6.1's, re-taken
  once above), at every stop.
- What `size:` means at each stop is recorded in `component-scope.md` §3.8, and §7 no
  longer lists it as open.

## 7. Step 5 - Layer 2, until the flow targets compile - done

Layer 2 proper, until the two verification targets of `component-scope.md` §6
compile: `HealthMes`'s "Notification" flow first, then `mobile-app-ux-journey`. It
follows Layer 1's order: the targets are written as source before anything is built
(as Step 2 did for screens), the one unknown is built next at its smallest, and the
vocabulary is added after that, ordered by what each target demands.

What is already decided, and not reopened here: a flow references screens and a
screen never knows it is in one (ADR-004); an edge names its source by quoting a
control's label (ADR-006); the flow page measures its anchors and draws its edges
when it loads (ADR-007); screens sit on a grid the author declares, not one a layout
engine computes (`component-scope.md` §6); and a flow is single-device
(`component-scope.md` §2).

A flow takes `--fidelity` as a screen does, because its screens are rendered screens
(ADR-005). Each target is checked against its reference at `lofi`, where its screens
show text as the reference's do, and rendered at `wire` as well, the stop
`component-scope.md` §5 names for flows drawn small.

### 7.1 Write the flow targets as source (first)

Hand-write both targets, with their screens, as though Layer 2 already existed, into
`examples/acceptance/`. Nothing is built. The screens are written with Layer 1 as it
stands; a screen that cannot be is a Layer-1 finding, which goes into
`component-scope.md` first, as §5.3 required of the acceptance screens.

Writing them forces the decisions no Layer-2 document can be written without:

- **Where a flow's screens live.** The parser already reads several roots from one
  file, and `HealthMes` puts two flows in one image. Either a flow file holds its
  screens, or it refers to screens in other files, which is an import construct the
  language does not have.
- **Whether an edge fits the node grammar.** Every line today is
  `<type> ["label"] [props] [{ children }]`, and the parser knows no vocabulary
  (ADR-001). An edge written `a -> b "label"`, as `component-scope.md` §4 sketches
  it, is new syntax; an edge written as a node is not. Which one wins is decided
  here, because the parser changes only for the first.
- **How the grid is declared.** `component-scope.md` §6 has `stage` double as the
  grid's column. `mobile-app-ux-journey` puts up to three screens in one stage, and
  `HealthMes` stacks its last two screens beside the fourth with no stage drawn at
  all, so rows need a declaration too.
- **How a step, a decision, a terminal and a note are written,** including a step's
  id (`1A`, `5`) and its caption.
- **Two marks in the targets that `component-scope.md` §4's inventory has no
  construct for:** the swipe gesture on `HealthMes`'s edge from screen 3 to 4, and
  `mobile-app-ux-journey`'s edge colours, one per transport mode. Each is decided
  against `component-scope.md` §2, as content or as appearance, the question §5 asked
  of a red suit.

`sitemap`'s dashed and two-way edges are in the inventory but in neither target. They
wait, as Step 2 let a type with corpus evidence but no demand wait.

The files are also measured against the `component-scope.md` §8 budget, the same way
the screens were, and the result is recorded there. §8 states its budget for screens;
whether a flow keeps to it is not yet known.

**Done when:** both files are written, every decision above is recorded in
`component-scope.md` §4 or, where it changes the pipeline, in `architecture.md`, and
the two flows' token costs are recorded in §8.

### 7.2 The flow page measures itself (second) - done

ADR-007 at its smallest: the first two screens of `HealthMes` "Notification" that
carry an edge from a control, screen 4 and screen 5, and the one edge from "Reply
with voice". This is the unknown in the step, for the same reason the routing spike
was in Step 1.

Built here: `cli.js` compiling a flow file to one page, the screens placed on the
grid by CSS, the edge's name resolved against the source, and the script that
measures and draws. Four things are decided by building them:

- **How the script finds the addressed element** without the screen's markup
  changing because a flow addresses it (ADR-007's open consequence).
- **The anchor table's form in the page,** and the driver reading it from a DOM dump,
  so `smoke` can assert on it.
- **Where Layer 2's modules sit.** `architecture.md` §4 leaves them out until Layer 1
  is done, which it now is; the boundary is drawn there, with no import from Layer 2
  into the parser's or renderer's internals beyond rendering a screen.
- **What retires with the spike.** `spike/flow-routing/` is replaced, and goes, with
  `style.js`'s line-height table and the two heights computed from it (`TITLE_H`,
  `CONTROL_H`), which only the spike reads. The spike's override of `.screen`'s
  centring margin is not carried over; the page places screens without it.

**Done when:**

- The edge leaves "Reply with voice" in the rendered PNG, at `lofi` and at `wire`.
- The anchor table in the page's DOM dump matches that button's box, and `smoke`
  asserts it.
- An edge naming a label the screen does not have, or has twice, or has only in `x:`
  copies, is rejected at compile time with a line number.
- `examples/login.ui`'s markup stays byte-identical to `examples/login.body.html`, and
  each screen's markup is the same in the flow as rendered alone.

### 7.3 `HealthMes` "Notification" (third) - done

The rest of the first target: its six screens in one row with the last two stacked,
step ids and captions, edges from whole screens, and the second edge from a control
("Reply with template"). Routing here is short: elbows from one screen to the next,
and from screen 4 up and down to the stacked pair.

### 7.4 `mobile-app-ux-journey` (fourth) - done

The second target adds what the first does not have: named, numbered `stage`s with
several screens each, `decision`s (diamonds and pills), `terminal`s, notes under every
step, edges into and out of flow nodes rather than screens, and long edges that cross
several stages. That last is `component-scope.md` §7's open question on routing
quality, which is answered here, by what the render shows, and closed or restated
with what was found.

**Done when, for each target (7.3, 7.4):**

- The acceptance file validates with no diagnostics and renders, without a line of it
  edited. If it has to change, the change goes into `component-scope.md` first and
  the file follows.
- Its render is checked against the reference image at `lofi`, and renders at `wire`.

## 8. Step 6 - the reference an author reads

Everything the plan specified is now built except one module of `architecture.md` §4:
`docs-gen.js`, which turns the vocabulary into `docs/dsl-reference.md`. Until it exists,
an author learns the language from the README, which lists the eight types the registry
slice started from, and from `component-scope.md`, which traces each type to the corpus
rather than saying how to write it. The reference comes before the two steps after it
because both assume it: Step 7 adds to the vocabulary, and Step 8 measures a reader
against it.

`theme.css.js` is not part of this step. Moving the stylesheet out of `renderer.js`
changes no output, and nobody reading the reference needs it.

### 8.1 One entry's documentation, end to end (first)

Defaults and what the registry holds for an author are settled, by trying the entry
shape on `row`, `columns`, `text`, `button`, `tab` and `to` and reading the page
docs-gen made of them. The shape is in `architecture.md` §3 and the reasons in
ADR-008. So is how a type is written: a synopsis on every entry, an `example` where
its use needs context, and a hand-written syntax section.

Until every entry has a `doc`, docs-gen leaves an undocumented entry off the page and
names it on stderr, so 8.2 can go in batches with every run passing and the gap still
visible. The filter goes with the last entry documented, and a missing `doc` becomes
the error the done criteria ask for.

Both layers stay on one page. If 8.2 makes it too long to scan, a generated contents
list comes first; a split, if one is still needed, is by role rather than by layer.
Layer 1 is where the vocabulary grows, a flow author needs both layers, and the name
and anchor checks work within one page.

The scoping below is kept as written.

**The one unknown, settled first:** what an author needs that the registry does not
hold. Each entry already says its role, its label, its children and its props, which
docs-gen can print as they are. Two things it cannot print:

- **What a type is for.** `architecture.md` §3 gives the entry a `doc` field for this,
  and no entry has one yet.
- **A prop's default.** `src/components/registry.js` keeps defaults in `render`, "the
  only place that reads them". The reference can only state a default if the schema
  holds it, or if the `doc` prose repeats what `render` does, which drifts.

Built here: `doc` on a handful of entries chosen to cover the shapes the reference has
to print (a container with stacking props, a control with a state flag, a composite
with child props, a flow node), docs-gen writing their part of the page, and the
decision on defaults. Whether an entry also carries a short example source is decided
by reading that page as an author would.

### 8.2 Every entry (second)

`doc` on every entry in the registry and in `src/flow/vocabulary.js`, and the whole
reference generated. An entry's `doc` says what the type is for and when to choose it
over its neighbour (`appbar` and `navbar`, `badge` and `chip`); the corpus evidence
stays in `component-scope.md`, which the reference does not repeat.

### 8.3 The README points at the reference (third)

The README keeps what the project is and how to run it, and stops listing the
vocabulary. Its quick start covers a screen, a flow and `--fidelity`, and its pipeline
and layout sections describe the modules as built. `architecture.md`'s marks that call
built parts unbuilt (the registry entry "not yet implemented") go at the same time.

The README also says what the language asks of an author, each with its reason: say
what an element is rather than how it looks, a flow is a graph, screen-flows rather
than flowcharts, static, placeholders rather than data. Several are enforced as errors,
which a new user would otherwise take for missing features. It states only what is
built, so the reference mark that would give back a copy's layout is not promised.

**Done when:**

- Every entry in the registry and in the flow vocabulary has a `doc`, as does every
  prop, and every entry that takes a label has a `labelDoc`. A missing one, or an
  `example` that does not compile, is an error when docs-gen runs.
- `docs/dsl-reference.md` is generated, says so in its header, and covers every type:
  its role, label, children, props with their values and defaults, flags and child
  props.
- `node src/docs-gen.js --check` exits non-zero when the committed reference differs
  from what it would generate, so the check runs from the repository alone, and
  `smoke` runs it.
- The README lists no vocabulary, and every command in it runs as written.

## 9. Step 7 - what the targets left

Three things the flow targets showed and Step 5 did not build. They come before Step 8
because two of them can change a target's source or its diagnostics, which Step 8
measures.

### 9.1 Pills (first)

7.4 names `mobile-app-ux-journey`'s decisions as "diamonds and pills", and every
decision is drawn as a diamond. Which of the reference's nodes are pills, and whether
a pill is a different thing from a diamond or the same decision drawn another way, is
decided against `component-scope.md` §2, as content or as appearance, the question 7.1
asked of the edge colours. If it is content, the decision is recorded in
`component-scope.md` §4 first and the acceptance file follows.

### 9.2 A warning on equal drawn text (second)

`component-scope.md` §7's direction on graph discipline: two nodes that draw the same
text get a warning asking whether they are one node. This is the validator's first
warning, so it decides what a warning is: a diagnostic that does not stop the compile,
printed with its line as an error is. The acceptance file has two deliberate cases,
the two "SEARCH TRAIN LINES" that lead to different places, so this also decides
whether an author can say that equal text is intended, or whether the file compiles
with the warning standing and the 7.3/7.4 criterion becomes "no errors".

### 9.3 A thumbnail's scale per device (third)

At `wire` every screen is drawn at 0.4 of its size, which leaves `HealthMes`'s watch
screens small beside a phone's. The scale is decided per `frame:` preset, checked on
both targets' `wire` renders.

**Done when:**

- `mobile-app-ux-journey`'s pills are drawn as the reference draws them, or the
  decision that they are diamonds is recorded in `component-scope.md` §4 and 7.4's text
  follows it.
- Two nodes drawing the same text produce a warning with a line number, and both
  targets compile as 9.2 decided.
- Both targets' `wire` renders show every screen at a legible thumbnail size.
- `component-scope.md` §7's graph-discipline question is closed or restated with what
  was built.

## 10. Step 8 - measure against other formats

`component-scope.md` §7's last open question, and the test of the claim the project
rests on (§8 of that file): that the source is cheaper than a screenshot and at least
as legible to an agent as the formats an agent is otherwise given. §8 has measured
cost; this measures legibility beside it.

### 10.1 The questions, before any format (first)

The set is fixed first: both flow targets and a few corpus screens, chosen to cover a
dense screen (`pet-sitting/03`, the one over budget) and a sparse one. For each, a
fixed list of questions with known answers ("where does Reply with voice lead?",
"which screens have a search field?"), written before any other format is, so no
question is fitted to one. How an answer is scored is decided here, on one flow in
Cyanotype and Mermaid only.

### 10.2 Every format (second)

Each item is written in the formats that can beat Cyanotype on some axis: Mermaid for
flows, PlantUML Salt for screens, Excalidraw JSON and draw.io XML for editable
canvases, and Figma SVG exports with text kept as text. Every version carries the same
screens, edges and notes, and records what it leaves out. They live outside
`examples/`, so `smoke` does not compile them. The images take the same questions;
the reference images stay out of the repository, as `docs/references/source-links.md`
requires, and only their scores are recorded.

**Done when:**

- Every version of every item has a token cost, measured as `component-scope.md` §8
  measures a source, and an accuracy over the question list, each question asked five
  times.
- The results are recorded in `component-scope.md` §8, and §7's question is closed or
  restated with what they show.
