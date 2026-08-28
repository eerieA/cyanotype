# What this DSL must be able to describe

The **scope** document: which UI/UX components and diagram constructs the language
has to express, derived element-by-element from the reference corpus in
`docs/references/`. `architecture.md` owns *how* the toolchain is built; this file
owns *what it has to say*.

Every vocabulary item below traces to at least one reference. If an item has no
reference, it does not belong here — that is the discipline this document exists to
enforce.

## 1. The two genres, and why one language can serve both

The corpus contains two kinds of artifact:

**Genre A — screen wireframes.** A single screen's layout and elements.
`Restaurant-ui-ux/*` (lo-fi and hi-fi of the same screens), `modern-wireframe-design`
(dashboard), `Accountability-buddy` (~40 mobile screens),
`ecommerce-website-wireframe/*` (6 desktop screens), `pet-sitting-app-wireframe/*`
(8 mobile screens).

**Genre B — screen-flow diagrams.** A graph whose nodes are screens and whose edges
are user transitions. `mobile-app-ux-journey` (6 named stages, phones as nodes,
labeled diamond/pill transitions), `HealthMes` (two flows: "Notification" and
"Screen Map"), `sitemap-by-ed-moss` (hierarchy layout, numbered `1.0`/`2.1.1`
addressing, a legend).

The decisive observation from the corpus: **in Genre B, every graph node is a Genre A
wireframe.** Not a labeled box — an actual rendered screen. In `mobile-app-ux-journey`
each node is a phone containing a real search field, list rows, and toggles; in
`HealthMes` each node is a watch containing real buttons; in `sitemap-by-ed-moss` each
node is a miniature page with a real sidebar and content grid.

That is precisely why PlantUML, Mermaid, and D2 are awkward at both genres. They offer
a graph language in which **a node's content is a string**. Genre B needs a graph
language in which **a node's content is a component tree**. No general diagram
language provides that, so authors either draw boxes labeled "Login Screen" (losing
the UI) or move to Figma (losing the text source).

So the two genres are not two languages to cram together. They are two layers with a
strict one-way dependency:

```mermaid
flowchart TB
    subgraph L2["Layer 2 — FLOW (a graph)"]
        F["flow / stage / step / decision / terminal / note<br/>edges with labels"]
    end
    subgraph L1["Layer 1 — SCREEN (a tree)"]
        S["screen / containers / controls / displays / composites"]
    end
    F -->|"references screens by name"| S
    S -.->|"never references flow"| F

    style L1 fill:#eef
    style L2 fill:#efe
```

**The invariant (ADR-004):** flow references screens; a screen never knows it is in a
flow. Consequences that make the second layer cheap rather than expensive:

- A screen is renderable alone. Genre A is the whole product with Layer 2 absent.
- A flow containing one screen renders as that screen. No special case.
- Layer 2 consumes Layer-1 output as **opaque boxes** — it needs each screen's
  rendered size, never its internals.
- Layer 2 adds no component vocabulary. It adds node/edge kinds and a screen
  reference.

## 2. Non-goals, stated before the inventory

These are settled scope decisions, not deferrals awaiting a champion.

**Not a general-purpose flowchart language.** Genre B is *screen*-flows: the nodes are
screens a user sees. Business-process notation — swimlanes by actor, system
boundaries, data stores, BPMN gateways — is out. The thing that makes this DSL worth
building is exactly that its graph nodes are wireframes; a node that is not a screen
dissolves that advantage and puts us back in Mermaid's territory, where we would
compete badly.

**No per-element visual control.** No `color:`, `font:`, `padding:`, `margin:`,
`border-radius:` on individual elements. The corpus justifies this: the lo-fi and
hi-fi Restaurant screens are the *same layout* at two fidelities. What differs is a
global rendering decision, not per-element authoring. An element says *what it is*
(`heading`, `button variant:primary`); the renderer decides how it looks. Admitting
per-element styling makes the DSL a worse CSS and destroys its concision.

**Fidelity is one knob on the render stage, not vocabulary.** See §5. This
supersedes the "no theming in v1" non-goal in `architecture.md` §6 — theming is not
open-ended styling, it is the fidelity axis, and it is in scope as a render-stage
concern only.

**No motion.** Edges in Layer 2 denote *navigation*, not animation.

**A flow is single-device.** All nodes in one Layer-2 flow share the `frame:` of §3.0,
and the validator rejects mixing device classes in a flow. Every Genre-B reference is
single-device — `HealthMes` is captioned "Apple Watch" and both of its flows are watch
frames throughout, `mobile-app-ux-journey` is all phone, `sitemap` is all page — so the
corpus gives no instance of a mixed-device flow in either direction. Settled here
rather than left open because the alternative, normalising nodes to a common width,
would distort the nodes it rescales: a watch screen laid out at desktop width is not a
watch screen, and per §1 Layer 2 consumes screens as opaque rendered boxes and so
cannot relayout them regardless. One frame per flow needs no scaling policy at all. A
real mixed-device flow entering the corpus reopens this under the two-sighting rule.

## 3. Layer 1 inventory — screen components

Shipped today (`src/renderer.js` `emitters`): `screen`, `column`, `row`, `box`,
`text`, `button`, `input`, `image`. Eight types. Everything below is measured against
that baseline — including `screen` itself, which ships but has no canvas props yet.

### 3.0 `screen` — the root

`screen` is shipped, and it is the fifth role in `architecture.md`'s taxonomy rather
than a container: it is the mandatory root of a Layer-1 document, it does not nest, and
it is the unit Layer 2 references by name (§4 `step`). Its props are therefore listed
here rather than mixed into §3.4.

The corpus is not a set of fidelity variants on one canvas — it is four distinct
**device classes**: `ecommerce/*` desktop, `pet-sitting/*` phone, `iPad mini 8.3`
tablet (the device is in the filename), `HealthMes` watch. A wireframe DSL that cannot
say "this is the 375pt-wide one" cannot express the corpus, because canvas width is
what decides whether a 4-across grid fits at all.

| Prop | Meaning | Evidence |
|---|---|---|
| `frame:` | device class — `desktop` / `tablet` / `phone` / `watch`. Expands to canvas dimensions *and* selects a bezel | phone (`mobile-app-ux-journey`, `pet-sitting/*`), watch (`HealthMes`), page (`sitemap`), tablet (`iPad mini 8.3`), desktop (`ecommerce/*`, `modern-wireframe-design`) |
| `size:` | explicit `WIDTHxHEIGHT` escape hatch; no bezel drawn | no corpus sighting — present so an unlisted canvas is expressible without adding a preset |
| `statusbar` | draw the clock/signal/wifi/battery strip | `pet-sitting/02`–`08`, on every mobile screen |

```
screen "Home" frame:desktop              # 1440x900
screen "Sitters" frame:phone statusbar   # 375x812
screen "Menu" frame:tablet               # 1024x768
screen "Rings" frame:watch               # 184x224
screen "Kiosk" size:1920x1080            # explicit, no bezel
```

`frame:` and `size:` are mutually exclusive — the validator rejects both on one screen.
Presets exist because the four device classes cover every reference in the corpus and
an author asking for "the mobile one" should not have to recall 375x812; one prop
carries both dimensions and bezel because neither alone is enough (`frame:phone` gives
the renderer no width, a bare width gives it no bezel).

Height defaults to *as tall as its content*. The dimension in a preset is a starting
canvas, not a viewport clip: `Accountability-buddy` and `ecommerce/*` screens are long
scrolls, and clipping them at 900px would truncate the reference.

Two deliberate omissions. **No `ratio:`** — wireframe layout is driven by absolute
width, and an aspect ratio cannot answer the question the renderer is asking. **No
responsive breakpoints** — one screen, one width; a page needed at two widths is two
`screen`s, which is how the corpus does it too.

### 3.1 Containers

| Type | Evidence |
|---|---|
| `row` `column` | shipped; universal in corpus |
| `box` | shipped; generic region |
| `card` | `modern-wireframe-design` stat tiles & panels; `Restaurant/Menu` item cards; `Accountability-buddy` plan cards; `ecommerce/01home` product cards; `pet-sitting/04` pet cards |
| `grid` | `Restaurant/Menu` 4-across item grid; `iPad mini 8.3` category row; `modern-wireframe-design` 4-across KPI row; `ecommerce/02` 4×4 product grid; `pet-sitting/03` 3-across sitter grid |
| `scroll` | `Accountability-buddy` long lists; `low-fidelity-wireframe-flow` tables |
| `section` | `iPad mini 8.3` and `Restaurant/Menu` alternate full-width bands ("View Our Menu", "Chef Recommended"); `ecommerce/01home` alternating bands ("Just in!", "Love our tea?", "Try our bestsellers") |

`grid` earns a place over nesting rows-in-columns because the corpus's most repeated
layout is an N-across wrapping card grid, and expressing that as manual rows forces
the author to hand-assign items to rows.

### 3.2 Displays (static leaves)

| Type | Evidence |
|---|---|
| `text` | shipped |
| `heading` | `iPad mini 8.3` "View Our Menu"; `ecommerce/01home` "Just in!"; `pet-sitting/03` "Top rated". Distinct from `text size:xl` because a heading is semantic, and fidelity rendering treats it differently |
| `image` | shipped — corpus renders these as X-crossed grey boxes (`iPad mini 8.3`, `Restaurant/Menu`) or plain grey fills (`ecommerce/*`, `pet-sitting/*`) |
| `icon` | `modern-wireframe-design` sidebar/KPI icons; `HealthMes` social icons; `pet-sitting/02` tabbar + card glyphs; `ecommerce/01home` subscription-benefit icons |
| `divider` | `modern-wireframe-design` sidebar "Main Menus"/"Others" separator |
| `badge` | `modern-wireframe-design` status pills ("Under Review", "Active", "Pending"); `low-fidelity-wireframe-flow` counts; `ecommerce/02` price pills ("$15"); `ecommerce/01home` "NEW PRODUCT" circle |
| `avatar` | `modern-wireframe-design` header; `Accountability-buddy` member lists; `low-fidelity-wireframe-flow` user rows; `pet-sitting/03` sitter circles; `pet-sitting/07` reviewer circles |
| `chart` | `modern-wireframe-design` bar/line/donut; `low-fidelity-wireframe-flow` sparkline/pie; `Accountability-buddy` progress rings |
| `placeholder` | `Accountability-buddy` onboarding illustrations — a deliberate "art goes here" block, distinct from `image`. Also `pet-sitting/01` logo circle, `ecommerce/*` "Logo" box |
| `rating` | `ecommerce/04product-details` 5 stars + "483 Reviews"; `pet-sitting/03` star + "4,9/5" + "(1,204 reviews)". Two independent references, and neither is expressible as icons-in-a-row without the author hand-placing five glyphs |
| `dots` | `ecommerce/01home` bestseller carousel indicator; `pet-sitting/04`,`05`,`06` in-card image dots; `Accountability-buddy` onboarding. A position indicator, *not* a carousel — see §3.6 |

`chart` is a **single type with a `kind:` prop** (`bar`/`line`/`donut`/`spark`), not
four types, and it renders as a schematic shape — never real data. A wireframe states
"a bar chart lives here"; it does not plot. This is the one place where refusing to
model data keeps a whole category cheap.

### 3.3 Controls (interactive leaves)

| Type | Evidence |
|---|---|
| `input` | shipped. Needs an `underline` variant — `ecommerce/06purchase` renders its whole payment form as label-over-underline fields, versus boxed fields elsewhere |
| `button` | shipped (`variant:primary` for the filled dark/orange CTAs throughout) |
| `search` | `iPad mini 8.3`; `modern-wireframe-design`; `low-fidelity-wireframe-flow`; `mobile-app-ux-journey`; `ecommerce/*` header ("Search product"); `pet-sitting/*` ("Enter your location", with a trailing pin icon) — frequent enough to beat `input placeholder:"Search…"` |
| `select` | `modern-wireframe-design` "Yearly ⌄"/"Monthly ⌄"; `Accountability-buddy` sign-up dropdowns; `ecommerce/03` filter dropdowns ("Tea type ⌄") |
| `checkbox` | `low-fidelity-wireframe-flow` task lists; `Accountability-buddy` feedback form; `ecommerce/03` "Caffeinated"/"Decaffeinated"; `ecommerce/05` gift/newsletter opt-ins — the latter shows one checked and one unchecked, so a `checked` flag is required |
| `radio` | `Accountability-buddy` feedback ("Very Satisfied" …); `ecommerce/06purchase` shipping method + payment option, each a filled dot in a bordered full-width row |
| `toggle` | `mobile-app-ux-journey` transition pills read as toggles; `Accountability-buddy` settings |
| `link` | `Restaurant/Menu` "Read more"; `modern-wireframe-design` "Sell all"; `iPad mini 8.3` footer nav; `ecommerce/*` footer columns; `pet-sitting/03` "View all"; `pet-sitting/04` "View more" |
| `chip` | `ecommerce/02`,`03` tea-type filter row (one selected); `pet-sitting/04`,`05` pet-type row (one selected); `pet-sitting/06`,`07` attribute tags ("Junior", "Loves company"); `ecommerce/04` variant selector ("Loose leaf tea" / "Tea bags", one selected). Four independent references and the corpus's most common selection control after `button` — needs a `selected` flag |
| `stepper` | `ecommerce/04product-details` "− 1 +" quantity; `ecommerce/05shopping-basket` "Quantity: − +". Second sighting promotes it out of the excluded list |

### 3.4 Composites (fixed internal structure)

These exist because the corpus repeats them constantly and hand-assembling them is
where a wireframe DSL becomes verbose enough to lose to a drawing tool.

| Type | Evidence |
|---|---|
| `field` | label + control — the single most repeated wireframe pattern, and the first composite `architecture.md` §2 scoped. `ecommerce/06purchase` is five stacked fields |
| `navbar` | `iPad mini 8.3` top nav; `modern-wireframe-design` header; `ecommerce/*` (logo + nav links + search, with the active link underlined — needs an `active` marker) |
| `appbar` | `pet-sitting/02`–`08` — back arrow + centred title, on every mobile screen. Distinct from `navbar`: mobile back-navigation, not site-wide links. `ecommerce/05`,`06` show the same idea as a standalone "‹ Back" |
| `sidebar` | `modern-wireframe-design` "Main Menus / Others" nav; `low-fidelity-wireframe-flow` left rail |
| `tabbar` | `Accountability-buddy` bottom tabs; `low-fidelity-wireframe-flow` "Overview / Chats / Events / Tasks"; `pet-sitting/02`–`08` HOME/PETS/SITTERS/SETTINGS with one active — confirms an `active` marker |
| `listitem` | `HealthMes` message rows; `modern-wireframe-design` job posts; `Accountability-buddy` challenge rows; `pet-sitting/07` review rows (avatar + name + title + body) |
| `table` | `low-fidelity-wireframe-flow` sales table; `modern-wireframe-design` applications/funnels tables. Needs column headers + repeated rows — the single most awkward thing to express with `row`/`column` by hand |
| `stattile` | `modern-wireframe-design` "Active Jobs 24" and the funnel KPI row — icon + label + number |
| `accordion` | `ecommerce/02`,`03` filter panel — stacked collapsible groups, and `03` shows "Caffeine" expanded with checkbox children while its siblings stay collapsed. Needs an `open` flag; the collapsed/expanded pair across two screens is exactly the state a wireframe exists to communicate |
| `banner` | `ecommerce/*` top promo strip ("For free shipping…", on all 6 screens); `modern-wireframe-design` trial notice; `pet-sitting/03`–`05` "Want to become pet sitter? / Join!" |
| `breadcrumb` | `ecommerce/04product-details` "Home › All products › Green Tea"; `low-fidelity-wireframe-flow` "🏠 › Sales". Second sighting promotes it out of the excluded list |
| `modal` | `sitemap-by-ed-moss` legend names "MODAL WINDOW" as a first-class kind; `Accountability-buddy` share sheet; `modern-wireframe-design` row context menu |

`frame` and `statusbar` are props on `screen` rather than composites — see §3.0.

Deliberately excluded: `progressbar` (`Accountability-buddy` only; `Restaurant`'s
countdown blocks are `badge`s in a `row`), `carousel` as a component — see §3.6.

**The two-sighting rule.** A construct enters the vocabulary when two *independent*
references show it; one sighting is deferred. The Miro sets promoted `breadcrumb` and
`stepper` (both listed as excluded in the first draft) and added `chip`, `rating`,
`accordion`, `banner`, `appbar`, `statusbar`, `dots`. Applying the rule
retrospectively is why `progressbar` stays out. Recorded so the next reference added
to the corpus is judged the same way.

### 3.6 State flags, not new components

The Miro sets are the first references to show the *same* control in two states, and
that changes what the vocabulary needs. `ecommerce/02` vs `03` differ only in which
accordion group is open and which chip is selected; `pet-sitting/04` vs `05` differ
only in the selected chip; `ecommerce/05` shows one checkbox ticked and one not.

A wireframe's job includes communicating that state, so these are props on existing
components, never separate types:

| Flag | Applies to | Evidence |
|---|---|---|
| `selected` | `chip` | `ecommerce/02`,`03`,`04`; `pet-sitting/04`,`05` |
| `checked` | `checkbox`, `radio` | `ecommerce/05`,`06` |
| `active` | `navbar`, `tabbar`, `sidebar` items | `ecommerce/*` underlined "Shop"; `pet-sitting/*` active tab; `modern-wireframe-design` sidebar |
| `open` | `accordion` group | `ecommerce/03` "Caffeine" expanded, siblings collapsed |
| `disabled` | controls | `Accountability-buddy` greyed CTAs; `pet-sitting/06` dimmed tags |

This also settles `carousel`: `ecommerce/01home` and `pet-sitting/04` both draw a
carousel as *the current frame plus a dots indicator plus a next-arrow* — all three
already in the vocabulary (`image`/`card`, `dots`, `icon`). A carousel is motion, and
per §2 the DSL renders the static frame it is showing. No `carousel` type.

### 3.5 Repetition — the one syntax addition Layer 1 needs

`Restaurant/Menu` contains 32 near-identical item cards. `ecommerce/02tea-selection`
contains 16 product cards whose only variation is a name and a price;
`ecommerce/03` repeats 9 cards with the *same* name ("Green Tea") throughout.
`Accountability-buddy` lists repeat 4–8 rows. `modern-wireframe-design` tables repeat
data rows. Wireframes are *full of* placeholder repetition, and writing 32 cards by
hand is exactly the failure mode that sends an author back to Figma.

`ecommerce/03` is the clearest evidence that this is repetition and not data: nine
cards, one label. The author was never expressing nine products.

Needed: a repeat count on any node — e.g. `card x:8 { … }` — meaning "render this
subtree N times". It is not a loop over data; there is no data. It is the wireframe
idiom "and more of these" made explicit. This is the highest-value single addition in
this document and applies to Layer 1 broadly, not to one component.

## 4. Layer 2 inventory — flow constructs

Six node/edge kinds and a screen reference. That is the whole layer.

| Construct | Evidence | Notes |
|---|---|---|
| `flow` | all three Genre B refs | the root of a flow document; `HealthMes` has two in one file, so a file holds ≥1 |
| `stage` | `mobile-app-ux-journey`'s 6 numbered columns ("Onboarding Page", "Primary Stage", … "Post-Planning"); `sitemap`'s "PRIMARY NAVIGATION" / "SECONDARY NAVIGATION" bands | a named, ordered group of steps — also the v1 layout primitive (§6) |
| `step` | every phone/watch/page node in all three refs | references a Layer-1 screen by name; carries an id (`1A`, `2B`, `5.6`) and an optional note |
| `decision` | `mobile-app-ux-journey` diamonds ("SELECT RAIL STATION"); the pills ("TOGGLE BY LINES OR STATIONS") | a branch point; edges out are the labeled options |
| `terminal` | `sitemap` "External Site" dashed boxes; `mobile-app-ux-journey` "PASS / PAYMENT PORTAL" | flow leaves the system |
| `note` | the numbered bullet annotations under every node in `mobile-app-ux-journey` and `HealthMes`; `sitemap`'s "Includes: • Campaign • Calendar" and "ACCESSIBLE AFTER TASK HAS BEEN PUBLISHED" | prose attached to a step or an edge. Load-bearing: in `mobile-app-ux-journey` the notes carry most of the actual UX reasoning |
| edge | all three | `a -> b "label"`. Needs: a label (`"BUY / USE PASS"`), a style distinction for the `sitemap`'s dashed "accessible after" vs. solid navigation, and bidirectional (`<->` in `sitemap` between Dashboard and Campaign) |

Two further facts the corpus forces:

**Edges may target an element inside a screen, not just the screen.** In
`mobile-app-ux-journey` and `HealthMes`, arrows originate from a *specific button*
("Reply with voice" → the Voice Message screen) with a visible dot on that control.
This is what a screen-flow diagram is *for* — "this control leads there" — so the
reference syntax needs `screen.element` addressing. This is the one place Layer 2
reaches into Layer 1, and it must stay read-only: it addresses an element, it never
modifies it.

**Reuse of one screen at many points.** `sitemap` shows `2.0 Content` twice (once as a
node, once as a return target drawn as a circle) with an explicit "ACCESS VIA 1.0
Dashboard, 4.0 Calendar" annotation. So a step is a *reference* to a screen, and one
screen may be referenced by many steps — which the one-way dependency already gives
us for free.

## 5. Fidelity — one knob, three stops

The corpus spans a wide fidelity range, and this is the scope risk that worries me
more than the two-genre question. `Restaurant-ui-ux` contains the same screens at two
fidelities; `modern-wireframe-design` implies real type and spacing;
`low-fidelity-wireframe-flow` is grey boxes.

The resolution: **the same source renders at any fidelity.** Fidelity selects a
stylesheet at the render stage. It never appears in the AST and never adds vocabulary.

| Stop | Corpus anchor | Rendering |
|---|---|---|
| `wire` | `low-fidelity-wireframe-flow` | grey boxes, no real text — labels become bars |
| `lofi` (default) | `iPad mini 8.3`, `Restaurant/Menu` | real text, grey fills, X-crossed image boxes, single neutral accent |
| `mid` | `modern-wireframe-design` | type scale, spacing scale, restrained palette, schematic charts |

There is no `hi` stop. High-fidelity visual design — real photography, brand color,
custom type — is a design-tool job, and chasing it is how this project would fail. The
`mid` ceiling is the meaning of "moderately high fidelity" in scope: it looks
*designed*, not *branded*.

Canvas size is the one thing fidelity does *not* control. `frame:`/`size:` (§3.0) are
authored props that reach the AST, because a 375pt screen and a 1440pt screen are
different wireframes rather than the same wireframe drawn two ways; the bezel those
props select is drawn by the render stage, and each stop draws it at its own weight.

The `wire`/`lofi` distinction also does real work for Layer 2: flow diagrams at
`mobile-app-ux-journey` scale need their node screens rendered small and schematic,
where full text would be illegible anyway.

## 6. What this costs to build

Layer 1 additions are cheap because they are registry entries in the design
`architecture.md` already specifies — one entry each, feeding validation, rendering,
and docs. The `x:` repeat count is a parser addition, small and local.

Layer 2 has one genuinely new engineering problem, and it should be named plainly:
**Layer 1 leans on the browser's box model, and that gives us nothing for arrows
between arbitrary boxes.** Edges need absolute positions and routed paths. Two ways:

- **Author-placed grid (recommended for v1).** The author declares stages and rows;
  the renderer places screens on that grid and routes orthogonal arrows. Deterministic,
  no layout engine, and it matches the corpus — all three Genre B references are built
  on a visible column grid, and `mobile-app-ux-journey`'s columns are literally named
  stages. `stage` therefore does double duty: a semantic grouping *and* the layout
  primitive.
- **Auto-layout.** A graph layout algorithm places nodes. Better for messy graphs,
  substantially more machinery, and a poor fit for a corpus that is already
  hand-gridded.

Sequencing matters, and it follows from the one-way dependency: **finish Layer 1
first.** Layer 2 is cheap *only because* screens are self-contained. Designing both at
once is how flow concerns leak into the screen tree and that cheapness is lost.

Suggested order:
1. Registry + validator per `architecture.md` (unblocks everything; no new scope).
2. Layer 1 vocabulary from §3, plus `x:` repeat and the §3.6 state flags → verify:
   every corpus Genre A screen is expressible. Use `ecommerce/03tea-selection-w-filter`
   (accordion state + chips + grid + repetition) and `pet-sitting/03pet-sitters-list`
   (appbar + statusbar + tabbar + ratings + banner) as the two acceptance screens —
   between them they exercise most of §3.
3. Fidelity stops from §5 → verify: one source renders at `wire` and `lofi`.
4. Layer 2 from §4 on an author-placed grid → verify: `HealthMes` "Notification" flow
   reproduces, then `mobile-app-ux-journey`.

## 7. Open questions

- **`table` and `chart` prop shape.** Both need *some* description of their content
  (column headers; series count) without becoming data-binding. Where the line sits is
  unresolved.
- **`x:` and validation.** Does a repeat count interact with nesting rules, and is
  `x:` on a `screen` meaningful? Probably an error.
- **Edge routing quality.** Author-placed still has to route around nodes.
  `mobile-app-ux-journey` has long edges crossing several stages; how ugly that gets is
  unknown until built.
- **`appbar` vs `navbar`.** Both are "bar at the top with navigation". Kept separate
  because their content differs structurally (back-arrow + centred title vs. logo +
  link row + search) and the corpus never mixes them. If the registry entries end up
  near-identical, merge them behind a prop.
- **Where `rating` stops.** `pet-sitting/03` shows a star, "4,9/5", and
  "(1,204 reviews)"; `ecommerce/04` shows five stars and "483 Reviews". One type with
  props, or a `row` of `icon` + `text`? Leaning to one type, but the prop shape is
  unresolved — same tension as `table`/`chart`.
- **The `mid` fidelity stop has one anchor.** `modern-wireframe-design` is the only
  reference at that level. Two would be better before committing to the stop's
  rendering rules.
