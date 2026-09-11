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

Two constructs in particular are unanswerable on paper, and both are named as open
in `component-scope.md` §7: the prop shape for `table` and `chart`, and where
`rating` stops. Writing the source for a screen that contains one settles them in
an afternoon.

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

Built in `spike/flow-routing/`; results in its `FINDINGS.md`, which owns them.
Both questions below were answered yes, with one qualification that changed the
design: an edge originates at a *container*, not at a leaf, because a leaf's
position cannot be computed without measuring text. That decision now lives in
`component-scope.md` §4, and ADR-004's opacity wording was widened in place
rather than superseded.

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

**`row` has nine props to port, not eight types' worth of settled ones.** `fill`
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

This is the field `component-scope.md` §7's anchor-naming question will want, and
it is deliberately not being settled here. That question is open between positional
names, which need no label at all, and authored labels, which need one. Writing
`'optional'` now would bet on the second and leave the renderer still dropping the
value. When the question resolves, the entry changes by one word - and if it
resolves toward labels, the real work is making the label render, not the field.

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

Before adding vocabulary, hand-write the `.ui` source for the three acceptance
screens named in `component-scope.md` §6, as though the whole vocabulary already
existed. Nothing is built in this step.

It tests the vocabulary as designed, and produces three things at once:

- Which types a real screen actually reaches for, as opposed to which the corpus
  justifies. A type with corpus evidence but no demand in any acceptance screen
  can wait in the document without being built.
- The unresolved prop shapes, forced into the open. The `accordion`, the `chip`
  row, and the `rating` in `ecommerce/03` cannot be written without deciding them.
- A target file the compiler must eventually accept, which is a stricter
  specification than prose and a ready-made test.

The three screens are also measured against the `component-scope.md` §8 token
budget here, while the vocabulary is still cheap to change. §8 asks for that
measurement after Layer 1 ships; an overrun found now is a scope signal that can
still act on the inventory.

## 5. Step 3 onward

Add Layer-1 vocabulary until acceptance screen 1 compiles, then 2, then 3,
ordered by what the screens demand rather than by walking
`component-scope.md` §3 top to bottom. Then the fidelity stops of §5, then Layer 2
proper, informed by whatever the §3.2 spike returned.

Left deliberately coarse: the spike and the acceptance screens will reorder what
comes after them.
