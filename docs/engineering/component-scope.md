# What this DSL must be able to describe

The **scope** document: which UI/UX components and diagram constructs the language has
to express, derived element-by-element from the reference corpus in `docs/references/`.
`architecture.md` owns how the toolchain is built; this file owns what it has to say.

Every vocabulary item below traces to at least one reference. If an item has no
reference, it does not belong here. This document exists to enforce that discipline.

## 1. The genres, and why one language can serve them

The corpus contains two established kinds of artifact, plus game UI, which is a
wireframe draft in one case (§3.7) and shipped-game screenshots gathered as component
evidence in the others (§3.9):

**Genre A: screen wireframes.** A single screen's layout and elements.
`Restaurant-ui-ux/*` (lo-fi and hi-fi of the same screens), `modern-wireframe-design`
(dashboard), `blogger-finance-dashboard` (dashboard), `Accountability-buddy` (~40 mobile
screens), `ecommerce-website-wireframe/*` (6 desktop screens),
`pet-sitting-app-wireframe/*` (8 mobile screens). `ever-accountable-sign-up` (a mobile
sign-up form, step by step). `adobe-photoshop` and `blender-4.4` are screenshots of
shipped desktop apps, gathered as evidence for `tree` (§3.4).

**Genre B: screen-flow diagrams.** A graph whose nodes are screens and whose edges are
user transitions. `mobile-app-ux-journey` (6 named stages, phones as nodes, labeled
diamond and circle transitions), `HealthMes` (two flows: "Notification" and "Screen
Map"), `sitemap-by-ed-moss` (hierarchy layout, numbered `1.0`/`2.1.1` addressing, a
legend).

**In Genre B, every graph node is a Genre A wireframe.** The node is an actual rendered
screen, where other tools draw a labeled box. In `mobile-app-ux-journey` each node is a
phone containing a real search field, list rows, and toggles; in `HealthMes` each node
is a watch containing real buttons; in `sitemap-by-ed-moss` each node is a miniature
page with a real sidebar and content grid.

That is why PlantUML, Mermaid, and D2 are awkward at both genres. They offer a graph
language in which **a node's content is a string**. Genre B needs a graph language in
which a node's content is a component tree. No general diagram language provides
that, so authors either draw boxes labeled "Login Screen" (losing the UI) or move to
Figma (losing the text source).

The two genres are therefore two layers with a strict one-way dependency:

```mermaid
flowchart TB
    subgraph L2["Layer 2 - FLOW (a graph)"]
        F["flow / stage / step / decision / terminal / note<br/>edges with labels"]
    end
    subgraph L1["Layer 1 - SCREEN (a tree)"]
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
- Layer 2 consumes Layer-1 output as **opaque boxes**: it needs each screen's rendered
  size, never its internals.
- Layer 2 adds no component vocabulary. It adds node/edge kinds and a screen
  reference.

## 2. Non-goals, stated before the inventory

These are settled scope decisions.

**Not a general-purpose flowchart language.** Genre B is *screen*-flows: the nodes are
screens a user sees. Business-process notation (swimlanes by actor, system boundaries,
data stores, BPMN gateways) is out. This DSL's graph nodes are wireframes; a node that
is not a screen dissolves that advantage and puts us back in Mermaid's territory,
where we would compete badly.

**No per-element visual control.** No `color:`, `font:`, `padding:`, `margin:`,
`border-radius:` on individual elements. The corpus justifies this: the lo-fi and hi-fi
Restaurant screens are the same layout at two fidelities. What differs is a global
rendering decision, not per-element authoring. An element says what it is (`heading`,
`button variant:primary`); the renderer decides how it looks. Per-element styling would
duplicate CSS and cost the DSL its concision.

**The derivability test.** The rule the two non-goals around this one are both instances
of: *if component identity determines a property, the author does not state it.* A
`dialogue` gets its tail because it is a `dialogue`; a `frame:phone` gets a bezel
because it is a phone; a `chart` gets a schematic shape because it is a chart. Applied
as a standing test on new candidates, it keeps the vocabulary from accreting props the
registry could have supplied, and it is the mechanism behind §8's claim that
renderer-derived visual density costs zero source tokens. Its limit: a property that
varies between two instances of the same component is not derivable, which is why §3.6's
state flags and the size classes below are authored rather than inferred.

**No overlap, rotation, or fanning.** `qs-grill-draft/card-phase-01` draws a hand of
seven playing cards on an arc with negative spacing, and `shop-01` tilts overlapping
cards and rotates a panel to a diamond. The DSL expresses that hand as a `row` of
`playingcard`s; how tightly they overlap and at what angle is a render-stage decision,
exactly like the per-element styling above. A container whose job is z-order and
rotation would be per-element visual control under another name.

**Fidelity is one knob on the render stage, not vocabulary.** See §5. This supersedes
the "no theming in v1" non-goal in `architecture.md` §6. Theming here means the fidelity
axis, and it is in scope as a render-stage concern only.

**No motion.** Edges in Layer 2 denote navigation, not animation.

**A flow is single-device.** All nodes in one Layer-2 flow share the `frame:` of §3.0,
and the validator rejects mixing device classes in a flow. Every Genre-B reference is
single-device (`HealthMes` is captioned "Apple Watch" and both of its flows are watch
frames throughout, `mobile-app-ux-journey` is all phone, `sitemap` is all page), so the
corpus gives no instance of a mixed-device flow in either direction. The alternative,
normalising nodes to a common width, would distort the nodes it rescales: a watch screen
laid out at desktop width is not a watch screen, and per §1 Layer 2 consumes screens as
opaque rendered boxes and so cannot relayout them regardless. A real mixed-device flow
entering the corpus reopens this under the two-sighting rule.

## 3. Layer 1 inventory: screen components

The inventory started from the eight types the first renderer drew: `screen`,
`column`, `row`, `box`, `text`, `button`, `input` and `image`. The tables below say
"shipped" for those, where the other types cite the corpus. The vocabulary as built is
`src/components/registry.js`, and `docs/dsl-reference.md` documents it.

### 3.0 `screen`: the root

`screen` is shipped, and it is the fifth role in `architecture.md`'s taxonomy rather
than a container: it is the mandatory root of a Layer-1 document, it does not nest, and
it is the unit Layer 2 references by name (§4 `step`). Its props are therefore listed
here rather than mixed into §3.4.

The corpus covers four distinct **device classes**: `ecommerce/*` desktop,
`pet-sitting/*` phone, `iPad mini 8.3` tablet (the device is in the filename),
`HealthMes` watch. A wireframe DSL that cannot say "this is the 375pt-wide one" cannot
express the corpus, because canvas width is what decides whether a 4-across grid fits at
all.

| Prop | Meaning | Evidence |
|---|---|---|
| `frame:` | device class: `desktop` / `tablet` / `phone` / `watch`. Expands to canvas dimensions and selects a bezel | phone (`mobile-app-ux-journey`, `pet-sitting/*`), watch (`HealthMes`), page (`sitemap`), tablet (`iPad mini 8.3`), desktop (`ecommerce/*`, `modern-wireframe-design`) |
| `size:` | explicit `WIDTHxHEIGHT` escape hatch; no bezel drawn | no corpus sighting; present so an unlisted canvas is expressible without adding a preset |
| `statusbar` | draw the clock/signal/wifi/battery strip | `pet-sitting/02`–`08`, on every mobile screen |

```
screen "Home" frame:desktop              # 1440x900
screen "Sitters" frame:phone statusbar   # 375x812
screen "Menu" frame:tablet               # 1024x768
screen "Rings" frame:watch               # 184x224
screen "Kiosk" size:1920x1080            # explicit, no bezel
```

`frame:` and `size:` are mutually exclusive, and the validator rejects both on one
screen. Presets exist because the four device classes cover every reference in the
corpus and an author asking for "the mobile one" should not have to recall 375x812; one
prop carries both dimensions and bezel because neither alone is enough (`frame:phone`
gives the renderer no width, a bare width gives it no bezel).

Height defaults to as tall as its content. The dimension in a preset is a starting
canvas, not a viewport clip: `Accountability-buddy` and `ecommerce/*` screens are long
scrolls, and clipping them at 900px would truncate the reference.

Two deliberate omissions. **No `ratio:`**, because wireframe layout is driven by
absolute width, and an aspect ratio cannot answer the question the renderer is asking.
**No responsive breakpoints**: one screen, one width; a page needed at two widths is two
`screen`s, which is how the corpus does it too.

#### `anchor:`: the one escape from document flow

| Prop | Meaning | Evidence |
|---|---|---|
| `anchor:` | pin a direct child of `screen` to one of nine viewport positions: `top-left` … `bottom-right`, `center` | `qs-grill-draft/card-phase-*` HUD top-left, hand of cards bottom, deck bottom-right |

Every other reference in the corpus is a document-flow layout, and `qs-grill-draft` is
the first that is not: its HUD, hand and deck are pinned to the viewport over a scene of
art (the customer, the table, the dish), and no §3.1 container places a child anywhere.

This is the closest thing in this document to per-element positioning, and it is
admitted where `padding:` is not because **anchoring is structural role, not
appearance.** "This is the persistent HUD" and "this is the deck you always draw from"
are facts about what a region is, the same kind of fact `frame:` records, and a
wireframe that cannot say them is describing a different screen. Padding says only how
something looks. The nine values are a closed vocabulary, not coordinates or offsets, so
the renderer never has to solve a layout problem.

Restricted to direct children of `screen` deliberately. Anchoring inside an arbitrary
container reintroduces a containing-block question the browser box model would have to
answer, and no reference needs it.

**Depth follows from role, so it is never authored.** An anchored child is drawn over
the in-flow content, which is the overlap §2 otherwise rules out, so the order is
stated here once. `card-phase-03` has three layers: scene art, the HUD, hand and deck
over it, and transient feedback over everything. They are, in order, the in-flow
children of `screen`, its `anchor:` children, and its `toast`s, and the renderer
stacks them in that order. Within a layer, what lies on something is its child, since a
container's children are drawn over it: the played cards sit on the dish, so they nest
in it. Elements that do not overlap need no order, so a `z:` prop has nothing to say.

A full-width bar at the top or bottom of a screen does not need `anchor:` either.
`ecommerce/*`'s promo strip is the screen's first child, so document flow already puts
it at the top; `pet-sitting/*`'s tab bar is a `bottomnav`, placed by its identity
(§3.4).

### 3.1 Containers

| Type | Evidence |
|---|---|
| `row` `column` | shipped; universal in corpus |
| `box` | shipped; generic region |
| `card` | `modern-wireframe-design` stat tiles & panels; `Restaurant/Menu` item cards; `Accountability-buddy` plan cards; `ecommerce/01home` product cards; `pet-sitting/04` pet cards |
| `grid` | `Restaurant/Menu` 4-across item grid; `iPad mini 8.3` category row; `modern-wireframe-design` 4-across KPI row; `ecommerce/02` 4×4 product grid; `pet-sitting/03` 3-across sitter grid |
| `scroll` | `Accountability-buddy` long lists; `low-fidelity-wireframe-flow` tables |
| `section` | `iPad mini 8.3` and `Restaurant/Menu` alternate full-width bands ("View Our Menu", "Chef Recommended"); `ecommerce/01home` alternating bands ("Just in!", "Love our tea?", "Try our bestsellers") |
| `footer` | `ecommerce/*`: newsletter sign-up, logo, and "Help" / "Other" link columns, on all six screens; `iPad mini 8.3` footer nav |
| `columns` | `modern-wireframe-design` sidebar + main; `low-fidelity-wireframe-flow` left rail + content; `ecommerce/03` filter rail + product area |

`grid` earns a place over nesting rows-in-columns because the corpus's most repeated
layout is an N-across wrapping card grid, and expressing that as manual rows forces
the author to hand-assign items to rows. The column count is `cols:` (`grid cols:3`);
children fill it left to right and wrap.

`columns` is the opposite case, which is why it is a separate type rather than a prop on
`grid`. A grid's children are interchangeable and wrap; a page skeleton's columns hold
different content and the author assigns it deliberately, so the hand-assignment `grid`
exists to avoid is the point here. Its column count is the number of its children, so it
takes no `cols:`; each child's width is its `span:` (§3.8) as a share of the spans'
total, and a child without one spans 1. A `columns` holding `heading span:2` and `image
span:3` is two columns, two fifths and three fifths wide. Per-column styling is not a
prop (§2).

A framed screen's only `columns` are its panes and reach its foot. Where a screen has
several, each is a band of a page, as in `ecommerce/03`, and ends with its content.

`footer` is a container rather than a §3.4 composite, because its contents vary: the
`ecommerce/*` footer holds a sign-up field, a logo and two link columns, and `iPad
mini 8.3`'s holds a row of links. What the type contributes is identity. Written as a
`section`, the closing band of a page is indistinguishable from the bands above it,
and by §2's derivability test the renderer can draw it as the page's end only if the
source says that is what it is.

The containers in this table take the stacking props `row`, `column` and `box` ship
with (`gap:`, `padded`, `pad:`, `align:`, `justify:`), because they lay out their
children the same way. `card-phase-03`'s HUD is a `card gap:8`.

`row` takes a **`fill`** flag: its children divide the row evenly instead of
shrink-wrapping their content. Every bar in the corpus is built this way
(`pet-sitting/02`–`08`'s four tabs span the screen, as do `ecommerce/*`'s nav links),
and a row of shrink-wrapped buttons leaves trailing empty space that reads as a layout
error. It is opt-in because an action row wants the opposite: `justify:flex-end` needs
its buttons shrink-wrapped to have anything to align. A label too long for its share is
truncated by the renderer, which is why §3.8's container type scale matters.

In a row without `fill`, `input` and `search` take the width the other children leave,
and two fields share it. This is not authored, by §2's derivability test: a text field
is wider than its text because it is a text field, as `ecommerce/*`'s newsletter field
is, with "Subscribe now" at the footer's right edge. So a row holding a field directly
leaves `justify:` nothing to place.

### 3.2 Displays (static leaves)

| Type | Evidence |
|---|---|
| `text` | shipped |
| `heading` | `iPad mini 8.3` "View Our Menu"; `ecommerce/01home` "Just in!"; `pet-sitting/03` "Top rated". Distinct from `text size:xl` because a heading is semantic, and fidelity rendering treats it differently |
| `image` | shipped; the corpus renders these as X-crossed grey boxes (`iPad mini 8.3`, `Restaurant/Menu`) or plain grey fills (`ecommerce/*`, `pet-sitting/*`) |
| `icon` | `modern-wireframe-design` sidebar/KPI icons; `HealthMes` social icons; `pet-sitting/02` tabbar + card glyphs; `ecommerce/01home` subscription-benefit icons |
| `divider` | `modern-wireframe-design` sidebar "Main Menus"/"Others" separator |
| `badge` | `modern-wireframe-design` status pills ("Under Review", "Active", "Pending"); `low-fidelity-wireframe-flow` counts; `ecommerce/02` price pills ("$15"); `ecommerce/01home` "NEW PRODUCT" circle; `blogger-finance-dashboard` trend pills ("↗ 20%", "↙ 8%") |
| `avatar` | `modern-wireframe-design` header; `Accountability-buddy` member lists; `low-fidelity-wireframe-flow` user rows; `pet-sitting/03` sitter circles; `pet-sitting/07` reviewer circles; `blogger-finance-dashboard` header |
| `chart` | `modern-wireframe-design` bar/line, and a donut splitting "Registered User" into Job Seeker / Employer; `low-fidelity-wireframe-flow` sparkline/pie; `Accountability-buddy` progress rings; `blogger-finance-dashboard` all four kinds in one screen: "Expenditure" donut with a "Total Value 83%" readout, "Income Cources" bars with a "2,313" callout, "Monthly income" area line with a "$574" point callout and month axis, a sparkline in the Visitors tile, each with a legend |
| `placeholder` | `Accountability-buddy` onboarding illustrations, a deliberate "art goes here" block, distinct from `image`. Also `pet-sitting/01` logo circle, `ecommerce/*` "Logo" box |
| `rating` | `ecommerce/04product-details` 5 stars + "483 Reviews"; `pet-sitting/03` star + "4,9/5" + "(1,204 reviews)". Two independent references, and neither is expressible as icons-in-a-row without the author hand-placing five glyphs |
| `dots` | `ecommerce/01home` bestseller carousel indicator; `pet-sitting/04`,`05`,`06` in-card image dots; `Accountability-buddy` onboarding. A position indicator, not a carousel (see §3.6) |
| `progressbar` | `Accountability-buddy` progress rings; `modern-wireframe-design` "Profile Completed 78%" ring; `built-by-buffalo`'s "A FEW STATS" row: five arcs reading 40%/80%/57%/83%/90%, each a numeral in a partial ring over a caption. Promoted by the second sighting; see the `kind:` note below |

`chart` is a **single type with a `kind:` prop** (`bar`/`line`/`donut`/`spark`), not
four types, and it renders as a schematic shape, never real data. A wireframe states "a
bar chart lives here"; it does not plot. This is the one place where refusing to model
data keeps a whole category cheap.

What a chart's author does write is its **text**. Both dashboards in the corpus label
their charts the same three ways, a legend naming the series, labels along the axis, and
a callout on one point or bar, and each is a fact about the design rather than a value
to plot:

```
chart kind:bar legend:"Total Engagements, Total View" axis:"Jan, Feb, Mar, Apr, May" callout:"350 Views"
chart "Total Value 83%" kind:donut legend:"Hosting, Tool, Promotion"
```

All three props are optional, and a donut's centre readout is the chart's label. The
renderer invents the bar heights and the curve. A list is comma-separated inside one
string: its entries are labels the renderer places in order and computes nothing from,
which keeps it on the near side of §3.5's line against data.

`progressbar` is a type rather than a fifth `chart kind:`. A donut chart shows a
composition: several series summing to a whole, schematic because §3.2 refuses to plot.
A progress indicator shows **one proportion of one thing**, and that single value is the
entire content, so an author writing `progressbar value:40` has said everything the
component says. Both of its sightings carry that value visibly (`built-by-buffalo`'s
percentage numerals, `Accountability-buddy`'s rings), which is what makes `value:` an
authored prop here and a plotted series there. It takes a `kind:bar`/`ring` prop for the
shape, on the same reasoning that gives `chart` one.

It also takes `chart`'s optional `legend:`, naming the two parts of the fill.
`modern-wireframe-design`'s ring keys its grey track "In Progress" and its dark fill
"Completed", and without a legend nothing says what the unfilled part means. As in
`chart`, the keys take the series shades in order, so the first entry names the track
and the second the fill:

```
progressbar "Profile Completed" kind:ring value:78 legend:"In Progress, Completed"
```

`rating` is one type, and it stops at **stars, value, and caption**, because both
sightings draw exactly those three and nothing else:

```
rating "483 Reviews" value:2.5             # five stars, two and a half filled
rating "(1,204 reviews)" value:4.9 compact # one star and "4.9/5"
rating "0 reviews" compact                 # no value: drawn as unrated
```

The scale is out of 5. `compact` is `pet-sitting/03`'s single star with a numeric
readout, the only difference between the two sightings; the label is the optional
review-count caption; an omitted `value:` is `pet-sitting/03`'s "no rating" sitter.
Writing it as a `row` of five shape glyphs was rejected: it is the hand-placement the
evidence row above names, it would need a per-glyph fill colour that §2 refuses, and
the stars follow from the identity under §2's derivability test.

What `rating` and `progressbar` do share (a single value drawn as a partial fill) is
shared in the renderer, as one drawing routine both call, not in the vocabulary. No
reference draws a bare geometric shape as content, so a basic-shape type has no sighting
to stand on.

**An icon is named, from an open set.** The name is the label of an `icon` leaf, and
an `icon:` prop on the types that carry one:

```
icon "arrow-right"
tab "HOME" icon:home active
search placeholder:"Enter your location" icon:pin
```

Which names are drawn is the renderer's: a few, such as the card suits, draw their
symbol at every fidelity stop, because the symbol is the content; the rest of the names
it knows draw a picture at `mid` and a placeholder at the other stops (§5); any other
name draws a placeholder everywhere. So the validator does not check names. A
closed list would need an entry for every `paw` a screen reached for, and a wireframe
has no reason to reject an icon the renderer cannot draw: the name still tells a
reader, or an agent working in the source, what goes there. The set of known names
grows with the screens written, and is render-stage data, not vocabulary.

### 3.3 Controls (interactive leaves)

| Type | Evidence |
|---|---|
| `input` | shipped. Needs an `underline` variant: `ecommerce/06purchase` renders its whole payment form as label-over-underline fields, versus boxed fields elsewhere. Takes a `value:`, as `search` does; see below |
| `button` | shipped (`variant:primary` for the filled dark/orange CTAs throughout) |
| `search` | `iPad mini 8.3`; `modern-wireframe-design`; `low-fidelity-wireframe-flow`; `mobile-app-ux-journey`; `ecommerce/*` header ("Search product"); `pet-sitting/*` ("Enter your location", with a trailing pin icon); `blogger-finance-dashboard` header; frequent enough to beat `input placeholder:"Search…"` |
| `select` | `modern-wireframe-design` "Yearly ⌄"/"Monthly ⌄"; `Accountability-buddy` sign-up dropdowns; `ecommerce/03` filter dropdowns ("Tea type ⌄"); `blogger-finance-dashboard` "Month View ⌄" |
| `checkbox` | `low-fidelity-wireframe-flow` task lists; `Accountability-buddy` feedback form; `ecommerce/03` "Caffeinated"/"Decaffeinated"; `ecommerce/05` gift/newsletter opt-ins; the latter shows one checked and one unchecked, so a `checked` flag is required |
| `radio` | `Accountability-buddy` feedback ("Very Satisfied" …); `ecommerce/06purchase` shipping method + payment option, each a filled dot in a bordered full-width row |
| `toggle` | `mobile-app-ux-journey`'s toggle switches, drawn in its yellow circles; `Accountability-buddy` settings |
| `link` | `Restaurant/Menu` "Read more"; `modern-wireframe-design` "Sell all"; `iPad mini 8.3` footer nav; `ecommerce/*` footer columns; `pet-sitting/03` "View all"; `pet-sitting/04` "View more" |
| `chip` | `ecommerce/02`,`03` tea-type filter row (one selected); `pet-sitting/04`,`05` pet-type row (one selected); `pet-sitting/06`,`07` attribute tags ("Junior", "Loves company"); `ecommerce/04` variant selector ("Loose leaf tea" / "Tea bags", one selected). Four independent references and the corpus's most common selection control after `button`; needs a `selected` flag |
| `stepper` | `ecommerce/04product-details` "− 1 +" quantity; `ecommerce/05shopping-basket` "Quantity: − +". Second sighting promotes it out of the excluded list |

A field's `placeholder:` is the hint it shows while empty, and its `value:` is what the
user has typed, drawn darker and in place of the hint. The two are separate because
whether a field is filled is state that a wireframe communicates. The
`ever-accountable-sign-up` email screen is drawn twice, showing "Valid email..." with
"Next" dimmed and then an address with "Next" enabled, and `adobe-photoshop`'s fields
hold values such as "100%" and "20 px". `value:` is a prop rather than a §3.6 flag
because what was typed is content: `search value:"lamp"` says what the results below it
answer.

### 3.4 Composites (fixed internal structure)

These exist because the corpus repeats them constantly and hand-assembling them is
where a wireframe DSL becomes verbose enough to lose to a drawing tool.

| Type | Evidence |
|---|---|
| `field` | label + control; the single most repeated wireframe pattern, and the first composite `architecture.md` §2 scoped. `ecommerce/06purchase` is five stacked fields |
| `navbar` | `iPad mini 8.3` top nav; `modern-wireframe-design` header; `ecommerce/*` (logo + nav links + search, with the active link underlined, which needs an `active` marker) |
| `appbar` | `pet-sitting/02`–`08`: back arrow + centred title, on every mobile screen. Distinct from `navbar`: mobile back-navigation, not site-wide links. `ecommerce/05`,`06` show the same idea as a standalone "‹ Back" |
| `sidebar` | `modern-wireframe-design` "Main Menus / Others" nav; `low-fidelity-wireframe-flow` left rail; `blogger-finance-dashboard` "Menu / Other" nav |
| `bottomnav` | `Accountability-buddy` bottom tabs; `pet-sitting/02`–`08` HOME/PETS/SITTERS/SETTINGS with one active, which confirms an `active` marker. Its items are `tab`s; see below |
| `listitem` | `HealthMes` message rows; `modern-wireframe-design` job posts; `Accountability-buddy` challenge rows; `pet-sitting/07` review rows (avatar + name + title + body) |
| `table` | `low-fidelity-wireframe-flow` sales table; `modern-wireframe-design` applications/funnels tables. Needs column headers + repeated rows, the single most awkward thing to express with `row`/`column` by hand |
| `stattile` | `modern-wireframe-design` "Active Jobs 24" and the funnel KPI row: icon + label + number; `blogger-finance-dashboard` follower tiles ("Instagram 56.830 Follower" with a trend `badge`) and the "This Month's Target 20.985K" tiles |
| `accordion` | `ecommerce/02`,`03` filter panel: stacked collapsible groups, and `03` shows "Caffeine" expanded with checkbox children while its siblings stay collapsed. Needs an `open` flag; the collapsed/expanded pair across two screens is exactly the state a wireframe exists to communicate |
| `tree` | `adobe-photoshop` Layers panel: groups nested three deep, some open and some closed, the current layer ("horns") on a filled row; `blender-4.4` Outliner: collections holding objects holding their data, with an icon per kind of object |
| `banner` | `ecommerce/*` top promo strip ("For free shipping…", on all 6 screens); `modern-wireframe-design` trial notice; `pet-sitting/03`–`05` "Want to become pet sitter? / Join!" |
| `breadcrumb` | `ecommerce/04product-details` "Home › All products › Green Tea"; `low-fidelity-wireframe-flow` "🏠 › Sales". Second sighting promotes it out of the excluded list |
| `modal` | `sitemap-by-ed-moss` legend names "MODAL WINDOW" as a first-class kind; `Accountability-buddy` share sheet; `modern-wireframe-design` row context menu |
| `dialogue` | speaker + prose. `qs-grill-draft/shop-01` "You're buying that…?" beside the Vendor panel; `narrative-phase-02` "Is it…?", `-04` "I agree. That must be it.", `-05` three stacked lines; `HealthMes` message rows are the same shape without a game frame |
| `toast` | transient unattached feedback, no speaker; one event, one or more lines. `qs-grill-draft/card-phase-03` "[Cookware 03] +10 FP / [Cookware01] +5 FP" floating over the hand, raised by the game and gone after a few seconds, and the same frame's blue tally bullets ("Tallying 232 FP !", "Pref cond *[metallic]* is hit!") |
| `radialmenu` | ring of items, one selected, with a readout naming the selection. `samsung-centerstage-menu`: eight icon+label sectors, a centre dismiss control, `Back`/`Home`/`Help` on an inner ring; `Dishonored-radial-menu`: twelve items, count `badge`s per item, the selection's name and count in the hub; `Fortnite-radial-menu`: six icon sectors under a "QUICK CHAT" title, selected sector highlighted, its label "NEED WEAPON" below the ring and the hub empty |

`field` is a label and **at most one child**, the control or value the label names:

```
field "Card number" { input variant:underline }
field "Extra Goal:" { checkbox "Do something" checked }
field "Clues:"
```

With no child it is an empty labelled slot, as `card-phase-03`'s "Clues:" is before
any clue is drawn. A second child is an error: two controls under one label are two
fields.

`stattile` is a label and a readout, with an optional `icon:`:
`stattile "Target FP" value:232/800 size:xl`. Unlike `rating`'s and `progressbar`'s
`value:`, the readout is text drawn as written, never a partial fill:
`modern-wireframe-design`'s "24" and `qs-grill-draft`'s "232/800" are both shown, not
plotted. `size:` gives it its magnitude (§3.8), which is how the HUD's target score
outranks its hand count.

`table` adds no types for its parts. Its children are `row`s, each row's children are
its cells, and the table aligns the cells into columns. **The first row is the
header**, by §2's derivability test: every table in the corpus has one
(`modern-wireframe-design`'s three, `low-fidelity-wireframe-flow`'s sales table), so
the first row is drawn as a header because of where it is. A headerless table has no
sighting; if one arrives, a `headless` flag covers it at no cost to the tables that
have headers. Rows whose cells differ are written out, and identical rows take `x:`
(§3.5).

`listitem`'s label is the item's title, an optional `icon:` leads it, and its children
are everything else the row holds:

```
listitem "Client Relations & Support" icon:building {
    text "Location: Remote" size:sm
    button "View Analytics"
}
```

`tree` holds `treeitem`s, which hold `treeitem`s, to any depth:

```
tree {
    treeitem "Records" open {
        treeitem "September" closed
        treeitem "Cost control" active
    }
    treeitem "README"
}
```

Nested `accordion`s could hold the same structure, but an accordion is a section of a
page whose content is anything, and a tree item is one row whose content is more rows.
The name is not `foldertree`, because neither reference shows files. An item that holds
something has an arrow, which tells it from a leaf, and an optional `icon:` leads its
label.

Deferred, though both references show it: **a tree's row controls.** Photoshop draws an
eye before each row, and Blender a checkbox, an eye and a camera at the end of some.
They can carry content: Photoshop's layer "15" is hidden, which only its empty eye box
says. But they are the same on nearly every row, so written per item they would cost
more than the tree. They wait for a way to write them once for the tree and only the
exceptions per item.

`dialogue` earns its place on the §3.4 test rather than on genre: `narrative-phase-05`
stacks three of them and the sequence repeats one across five frames, so hand-assembling
speaker-plus-body every time is the verbosity that sends an author to a drawing tool. It
is not game-specific (a chat bubble is the same composite), and the speaker label is
what distinguishes it from a `card` holding two `text`s.

`bottomnav` is named for its position because the position is part of what it is. A bar
of tabs is three different components depending on where it sits: across the top of an
app it is `navbar`, down the side it is `sidebar`, and pinned to the bottom it is this.
The neutral name `tabbar` invites that confusion: `low-fidelity-wireframe-flow`'s tab
strip, which sits in document flow, could be taken for a sighting of it. By §2's
derivability test the pinning follows from the identity, so a `bottomnav` takes no
`anchor:`: it sits at the bottom of the screen because it is a `bottomnav`, as
`statusbar` sits at the top.

Its items are a `tab` type rather than `button`s, on the reasoning §3.6 gives for
`chip`: `active` belongs to a tab, and as a `button` prop it would be accepted on
every button in the screen. In a `bottomnav` a tab is a label with an icon above it.

`navbar` reuses `tab` for its links. `ecommerce/*`'s underlined "Shop" marks the
current section, the same fact a bottomnav's active tab records, so it is the same
item with the same flag; in a navbar a tab is a bare label. Writing them as `link`s
would put `active` on every link in the screen.

Deferred at one sighting: **in-content tabs.** `low-fidelity-wireframe-flow`'s
"Overview / Chats / Events / Tasks" switches views within one page, sits in document
flow under a header, and marks the active tab with an underline. A second sighting
admits it as a `tabs` container in flow, reusing `tab` and `active`, since a tab means
the same thing in either place.

Deferred at one sighting: **icon-only tabs.** `mobile-app-ux-journey`'s bottom bar is
four unlabelled circles on every screen. A `tab` requires its label, so the acceptance
flow leaves the bar out rather than invent names for it, a fidelity loss against that
reference. A second sighting makes the label optional where `icon:` is given.
(`Accountability-buddy`'s tabs carry labels under their icons, so it is not one.)

`toast` and `dialogue` stay separate because a dialogue is attributed. A toast has no
speaker and belongs to no character; it reports that something happened. Merging them
would put an empty speaker slot on every notification in the corpus.

A toast is a container of `text` lines rather than a labelled leaf, because a toast is
one event and an event can carry several lines: the Cookware box's two awards appear and
disappear together, so they are one toast. That it is drawn as a box and the tally as
bare bullets is appearance. Where a toast sits is not authored, unless it belongs with
what raised it. Written directly under `screen`, a toast is unattached: the renderer
stacks a screen's toasts in source order in one column at the canvas's right edge, over
everything else, as `card-phase-03` floats its tally. Written inside another element's
group, it is drawn there, beside what raised it: `card-phase-03`'s cookware bonuses come
from cards in the deck, so that toast is grouped with the Deck button, and the
relationship is stated by the source's structure rather than by a placement prop. How
long a toast stays is behaviour, which §2's "No motion" keeps out of the source; the
wireframe draws the frame in which it is visible.

`radialmenu` is admitted on structural convergence across domains: an appliance UI and
two unrelated games arrive at the same composite: a ring of items, one `selected`, and a
readout naming the selection. Its children are ordinary vocabulary (`icon`, `text`,
`badge`) and its selection is §3.6's flag, so what the type contributes is the
arrangement, and per §2's derivability test the arrangement follows from the identity: a
`radialmenu` gets a circle because it is one. Per-child `angle:`/`radius:`/`start:`
therefore stays out; that is `padding:` in polar coordinates.

The three references disagree about where the selection readout sits: in the hub
(`Dishonored`), below the ring with the hub empty (`Fortnite`), or absent in favour of a
dismiss control (`samsung`). That disagreement makes placement a render-stage decision
rather than authored. The author says the menu has a selection; the renderer decides
whether that lands inside or beneath the ring. Whether the hub is additionally an
author-fillable slot is unsettled, and only `samsung`'s dismiss button argues for it.

Deferred at one sighting: **concentric rings.** Only `samsung-centerstage-menu` splits
its items across an inner and an outer ring, and a second reference decides whether that
is a `ring:` prop on children or nesting one `radialmenu` inside another. Until then a
radial menu has one ring.

`frame` and `statusbar` are props on `screen` rather than composites (see §3.0).

Deliberately excluded: `carousel` as a component (see §3.6). (`Restaurant`'s countdown
blocks are `badge`s in a `row`, not a progress indicator; `progressbar` itself moved to
§3.2 on its second sighting.)

**The two-sighting rule.** A construct enters the vocabulary when two *independent*
references show it; one sighting is deferred. The Miro sets promoted `breadcrumb` and
`stepper` and added `chip`, `rating`, `accordion`, `banner`, `appbar`, `statusbar`,
`dots`. `qs-grill-draft` then added `dialogue`, `toast`, `anchor:` and, as an exception,
`playingcard`, and deferred one candidate (see §3.7). The radial/hexagonal references
then added `radialmenu` and promoted `progressbar`, which this rule had held out when
applied retrospectively. `name:` on `input` and `search`, and `span:` in a `column`, are
exceptions on one sighting, Lichra: each is an existing prop on more types, not a new
construct.

### 3.6 State flags, not new components

The Miro sets are the first references to show the same control in two states, and that
changes what the vocabulary needs. `ecommerce/02` vs `03` differ only in which accordion
group is open and which chip is selected; `pet-sitting/04` vs `05` differ only in the
selected chip; `ecommerce/05` shows one checkbox ticked and one not.

A wireframe's job includes communicating that state, so these are props on existing
components, never separate types:

| Flag | Applies to | Evidence |
|---|---|---|
| `selected` | `chip`, `playingcard` | `ecommerce/02`,`03`,`04`; `pet-sitting/04`,`05`; `qs-grill-draft/card-phase-03` played 10 and K |
| `checked` | `checkbox`, `radio` | `ecommerce/05`,`06` |
| `active` | `navbar`, `bottomnav`, `sidebar` items | `ecommerce/*` underlined "Shop"; `pet-sitting/*` active tab; `modern-wireframe-design` and `blogger-finance-dashboard` sidebars |
| `active` | `treeitem` | `adobe-photoshop` "horns" on a filled row; `blender-4.4` "Collection" in a brighter label |
| `open` | `accordion` group, `treeitem` | `ecommerce/03` "Caffeine" expanded, siblings collapsed; `adobe-photoshop` "accessories" and "bag"; `blender-4.4` "Collection" |
| `closed` | `treeitem` | `adobe-photoshop` "cat", "hair" and "belt", each an arrow with nothing shown inside |
| `disabled` | controls | `Accountability-buddy` greyed CTAs; `pet-sitting/06` dimmed tags |

**Flags, not a `state:` prop, and on their own types, not on `button`.** A chip and
an accordion group are tempting to write as `button` with a state value
(`button "Green tea" state:selected`). Three things rule it out:

- **An absent flag is the default state, at zero tokens.** A row of four chips with
  one selected spends one token on state; a `state:` prop spends one on every chip
  whose state is `normal`.
- **A flag is legal only where it means something.** If `selected` were a `button`
  prop it would be accepted on "Sign in", where it says nothing. Restricting it to
  `button variant:chip` makes one prop's validity depend on another's value, a second
  kind of registry rule for the validator to carry. As its own type, `chip` owns
  `selected` and the registry rejects `button selected` with no extra machinery.
- **An accordion group is a container, not a control.** `ecommerce/03`'s open
  "Caffeine" group holds checkboxes, and a button has no children. Each `accordion` is
  one group; its children are its expanded content and are drawn only when the group
  is `open`, so toggling a group between two screens changes one flag rather than
  adding and deleting its contents.

Two more rules cover `treeitem`:

- **`closed` is not the opposite of `open` written out.** An item whose children are
  written and which is not `open` is drawn closed, as an accordion is. `closed` is for
  one whose contents are not written: without it, Photoshop's "cat" would look like a
  leaf. An `accordion` needs no such flag, since it always has its arrow.
- **A tree's current item is `active`, not `selected`.** A tree has one across all its
  levels, as a `sidebar` has one current tab, while `selected` means chosen among
  siblings.

```
accordion "Caffeine" open {
  checkbox "Caffeine free"
  checkbox "Low caffeine" checked
}
row gap:8 {
  chip "Black tea"
  chip "Green tea" selected
}
```

**One screen, one state.** A menu, sheet or modal that an interaction opens is drawn in
the screen for the state where it is open, over the content it opens from, and never in
the resting screen. `modern-wireframe-design`'s row menu and `Accountability-buddy`'s
share sheet are both drawn over their parent, and each is a second state of that screen:
"Dashboard" and "Dashboard, row menu open" are two screens, as `ecommerce/02` and `03`
are. A toast follows the same rule, since `card-phase-03` is the moment in the turn when
its toasts show. This is a convention rather than a validator rule, because whether a
screen shows its resting state is the author's intent.

This also settles `carousel`: `ecommerce/01home` and `pet-sitting/04` both draw a
carousel as the current frame plus a dots indicator plus a next-arrow, all three already
in the vocabulary (`image`/`card`, `dots`, `icon`). A carousel is motion, and per §2 the
DSL renders the static frame it is showing. No `carousel` type.

### 3.5 Repetition: the one syntax addition Layer 1 needs

`Restaurant/Menu` contains 32 near-identical item cards. `ecommerce/02tea-selection`
contains 16 product cards whose only variation is a name and a price; `ecommerce/03`
repeats 9 cards with the same name ("Green Tea") throughout. `Accountability-buddy`
lists repeat 4–8 rows. `modern-wireframe-design` tables repeat data rows. Wireframes are
full of placeholder repetition, and writing 32 cards by hand is the failure mode that
sends an author back to Figma.

`ecommerce/03` shows this is repetition: nine cards, one label. The author was never
expressing nine products.

Needed: a repeat count on any node, e.g. `card x:8 { … }`, meaning "render this subtree
N times". It is not a loop over data; there is no data. It is the wireframe idiom "and
more of these" made explicit, and it applies to Layer 1 broadly rather than to one
component.

**`x:` and written-out copies are not two spellings of one thing.** `card x:9 { … }`
says the copies are interchangeable; nine written-out cards say they are nine different
things. An agent editing the first edits all nine, and editing one of the second edits
one. So there is one correct form for each case: identical sibling subtrees are written
with `x:`, and copies are written out only when what differs between them is content.

**`varies` covers the case between the two.** `ecommerce/03`'s nine cards share a
name, but their prices differ ($15, $31, $12…), and that they differ is part of what
the wireframe conveys: different products at different prices, even though no single
price matters. Without a way to say so, the author must either drop the fact or write
nine cards to keep it. A `varies` flag on a leaf inside an `x:` subtree says "this
value is an example, and each copy shows a different one":

```
card x:9 {
    image
    text "Green Tea"
    badge "$15" varies
}
```

Copies that differ only in a `varies` leaf are still written with `x:`. The flag is
valid only beneath an `x:`, since outside one nothing repeats. How the variation is
drawn is a render-stage decision: numerals are varied deterministically from the
example, as the designer did by hand, but varying a word would mean inventing content,
so words are drawn as written and the variation is recorded in the source alone. The
first copy shows the example; each later copy scales every numeral by a fixed factor
for its position and keeps its decimal places, so `badge "$15" varies` reads $15,
$21, $12, $18 and so on. It
does not reach `pet-sitting/03`'s sitter cards, whose names are their content, so
they stay written out.

Rejected: a list of example values cycled across the copies
(`badge values:"$15 $31 $12"`). It is more precise, and it is the loop over data this
section rules out, arriving one field at a time.

**`x:` is not valid on a `screen`.** The idiom is "and more of these" within a screen,
and N identical copies of a whole screen say nothing that one copy does not. Elsewhere
the copies are siblings in the written node's parent, so a rule about the parent holds
for each of them: `card x:3 span:2` inside `columns` is three children of span 2.

### 3.7 Genre C: game UI, first sighting

`qs-grill-draft/` is a card-game UI draft, and it is the corpus's first artifact that is
neither a screen wireframe nor a screen-flow diagram. Most of it is already expressible:
the HUD is `card` + `stattile` + `field`, the customer and vendor panels and the pack
boxes are `box`/`placeholder`, "Served!" is a `heading`, and the buttons are `button`s.
The constructs that were not are recorded here with how each was judged.

Admitted, because each clears the two-sighting rule on its own merits and generalises
past games: `dialogue` and `toast` (§3.4), `anchor:` (§3.0). None of them is a game
component; the game draft is simply where the gap became visible.

Admitted on one sighting, as an exception to the rule: **`playingcard`**, a game object
with an authored face. `card-phase-03` is an acceptance screen (§6) and playing cards
are most of its content. Written as `card { text; icon }` blocks, seven cards are the
hand-assembly §3.4 exists to prevent, and the screen loses the selection the designer
drew, since `selected` on `card` would be accepted on every product card in
`ecommerce/*`, the leak §3.6 rejects for `button`. The distinct name settles the
collision with §3.1's `card`, which stays a UI container. The rank is the label and
the suit an `icon:`, by §3.2's convention:

```
playingcard "10" icon:heart selected
```

A played card is not a state: it sits on the dish, so it is the dish's child (§3.0).

Deferred at one sighting:

| Candidate | Sighting | Promotion trigger |
|---|---|---|
| varied-size tile grid | `shop-01`'s unequal pack boxes | a second reference showing *deliberate* unequal tile sizes. Held back because spans (`span:2x1` per child) are per-element layout control, which §2 rules out |

Rejected outright: fanned/rotated/overlapping layout, which renders as a `row` (see §2).

What stays unresolved is how to describe a sequence of game states. `card-phase-01`–`06`
and `narrative-phase-01`–`05` are one screen at six and five points in a **turn**: same
composition, different game state, sequence numbered in the filenames. `card-phase-05`
("Goes for another 2 rounds") is a time ellipsis, not a screen. That is a temporal
sequence: not navigation, so Layer 2's edges do not describe it, and §2's "No motion"
currently excludes it. §7 carries it as an open question, because whether this DSL
describes state progression over time is a scope decision.

Where the sequences are already served: `narrative-phase-01`–`04` differ only in
redacted bars going grey → blue and a button label changing, which is the §3.6
state-flag pattern exactly. Frames of one screen in different states need no new
vocabulary. Only their ordering does.

### 3.8 Size classes: relative magnitude, not measurement

Like §3.6's flags, these are cross-cutting props rather than types. They exist because
§2 discards the information that layout questions need, and an agent working in the
source (§8) cannot otherwise ask whether a region dominates its neighbours.

| Prop | Applies to | Values |
|---|---|---|
| `size:` | any display or control leaf, and `stattile`, whose readout it sizes | `sm` / `md` / `lg` / `xl`; unwritten is `md`, or `lg` for a `heading` and a `stattile` readout, whose content is the magnitude |
| `span:` | direct children of `columns` | integer share of the parent's width; default 1 |
| `span:` | direct children of `column` and `sidebar` | integer share of the height left over; unwritten is the child's own height |

The corpus forces the distinction constantly: `modern-wireframe-design`'s KPI numerals
against its row labels, `qs-grill-draft`'s `232/800` against the `Hands 1/3` beneath it,
`ecommerce/01home`'s "Just in!" band heading against its card titles; and for `span:`,
`modern-wireframe-design`'s narrow sidebar against its wide main area, `ecommerce/03`'s
filter rail against its product grid.

The share of a height comes from Lichra, a desktop note app whose window splits into panes
side by side and stacked. The author states it, because stacked panes look like any other
stacked content to the renderer. It is the same word because it is the same idea, a share
of the parent along the direction it lays its children out.

**Why this is not the per-element visual control §2 rules out.** A size class is a role
in a scale the renderer owns; `font-size:22px` is an appearance the author owns. The
renderer decides what `lg` means at each fidelity stop, and it may mean different things
at `wire` and `mid`, which is the property §2 demands and a measurement cannot have.
This is the same argument that admitted `anchor:` in §3.0, and it is bounded the same
way: a closed ordinal vocabulary, not a continuum.

What `size:` draws as at each stop:

| Stop | `sm` / `md` / `lg` / `xl` |
|---|---|
| `wire` | `lofi`'s scale drawn as bars: a bar is as long as its label and as thick as the label's size, and keeps its line, so every box at `wire` is the size it is at `lofi` and a screen measured for Layer 2 (ADR-004) measures the same at both |
| `lofi` | 12 / 14 / 18 / 24px |
| `mid` | 12 / 14 / 20 / 28px: wider steps at the top, as `modern-wireframe-design`'s headings and figures stand further above its body text |

These are authored rather than derived because they fail §2's derivability test in its
stated way: two `text` leaves in one screen differ in magnitude, so component identity
cannot supply it.

Deliberately not included: `sm`/`lg` on containers, as a statement about the container's
own size. A container's size follows from its contents and its `span:`, and admitting
both would give two mechanisms for one question. If a real reference needs a container
sized against its siblings, that is a `columns` + `span:` case.

**Open: `size:` on a container as an inherited type scale.** A different meaning of
the same prop from the one ruled out above. A tab bar's four labels share one type
size, and stating it four times is both verbose and a thing that drifts when one is
edited; `row size:lg { … }` would set the scale for the row's leaves and say nothing
about the row's own dimensions. The two readings need distinguishing before either is
built: one sizes the box, the other sizes the text inside it, and the current single
prop name cannot carry both.

This has practical weight beyond concision. A leaf whose label exceeds its share of a
`fill` row is truncated by the renderer, so the author's recourse is to set a smaller
type scale for that row and re-render, a loop that needs the container-level prop to
exist. Whether it is `size:` inherited, a distinct prop, or per-leaf `size:` accepted
as the cost, is unresolved.

**Cost against §8.** Every size class is a token an image does not charge for, so the
budget is the check on this section: if the §6 measurement shows size classes pushing
acceptance screens toward the ceiling, the scale narrows to three values before anything
else is cut. This is the first construct admitted knowing it works against the token
objective, and should be the first reconsidered if that objective is missed.

### 3.9 Radial and hexagonal layout, and why they split

Radial menus and hexagonal grids were raised together, as one question about game and
spatial UI, and six references were gathered to settle it: `samsung-centerstage-menu`,
`Dishonored-radial-menu`, `Fortnite-radial-menu`, `honeycomb-layout`,
`built-by-buffalo-hexagonal-layout`, `the-sequence-game-ui-1`. They resolve in opposite
directions: the two candidates look alike only until the references are compared.

**Radial: admitted.** Three independent references converging across an appliance and
two unrelated games (see `radialmenu` in §3.4).

**Hexagonal: one sighting, deferred.** The three hexagonal references have almost
nothing structurally in common, and under a rule that counts independent sightings of
the same construct, they are not three sightings of one thing:

| Reference | What it actually is | Expressible today as |
|---|---|---|
| `honeycomb-layout` | four labeled steps in a staggered strip over a decorative honeycomb background; the hexes behind them hold no content | a `row` of four `card`s (or `stattile`s); the honeycomb is §2 appearance |
| `built-by-buffalo` | ~14 hexagonal tiles of images and labels, staggered across three rows, a portfolio gallery of interchangeable items | nothing; this is the real hex-container case |
| `the-sequence-game-ui-1` | a puzzle **board**: hexes at fixed coordinates, some empty, some holding oriented pieces, two labeled `C1`/`C2` cells, a numbered path (1–7) through the cells, plus a piece tray and transport bar | the tray, transport, and counter, yes; the board as a `placeholder` |

So hexagonal tiling of content has one sighting, and it is deferred on the ordinary
rule. Hexagonal boards are a different matter; `the-sequence` is kept as the anchor that
shows where the line falls rather than as a candidate.

| Candidate | Sighting | Promotion trigger |
|---|---|---|
| hex tiling | `built-by-buffalo` only | a second reference tiling interchangeable content items in hexagons. Settle then whether it is a type or `grid tiling:hex`. §3.1's grid-versus-`columns` argument points at the prop, since hex tiles are interchangeable and wrap, which is already `grid`'s job, and only the packing differs |
| hex **board** | `the-sequence-game-ui-1` | likely never. A board's cells carry content and adjacency, not layout: describing that screen needs per-cell occupancy, piece orientation, and path order, which is a game-state format, not a wireframe. §3.2's `chart` drew this boundary first, and the wireframe of a board is a `placeholder`, exactly as a wireframe says a chart lives here without plotting |

The board case also fails §8 in a way `x:` cannot rescue, and the contrast with §3.5 is
exact: `ecommerce/03` was nine cards under one label, where the author was never
expressing nine products, whereas a board author is expressing each distinct cell.

**Spatial UI remains a §2-level scope question, not a component.** Neither radial
reference is an AR/MR artifact (one is an appliance, one is a flat-screen game), so
`radialmenu` enters on its own evidence and grants nothing to spatial UI. The original
motivation there was ergonomic, reachable without precise pointing, which is a claim
about physical reach that §2 and §8 jointly discard the information to evaluate (§8:
"the absolute half stays out of reach by design"). The load-bearing parts of spatial UI
are depth, world- versus head- versus hand-anchoring, occlusion, and gaze targets; per
§2's single-device reasoning, a 2D projection of a volumetric layout is no more that
layout than a watch screen at desktop width is a watch screen. If AR/MR becomes a target
it arrives as a `frame:` class and a scope decision, driven by references, not as a
component admitted ahead of them.

## 4. Layer 2 inventory: flow constructs

Six node/edge kinds and a screen reference. That is the whole layer.

| Construct | Evidence | Notes |
|---|---|---|
| `flow` | all three Genre B refs | the root of a flow document; `HealthMes` has two in one file, so a file holds ≥1 |
| `stage` | `mobile-app-ux-journey`'s 6 numbered columns ("Onboarding Page", "Primary Stage", … "Post-Planning"); `sitemap`'s "PRIMARY NAVIGATION" / "SECONDARY NAVIGATION" bands | a named, ordered group of steps; also the v1 layout primitive (§6) |
| `step` | every phone/watch/page node in all three refs | references a Layer-1 screen by name; carries an id (`1A`, `2B`, `5.6`) and an optional note |
| `decision` | `mobile-app-ux-journey` diamonds ("SELECT RAIL STATION"); its circles ("TOGGLE BY LINES OR STATIONS", "SEARCH TRAIN LINES") | a branch point; edges out are the labeled options. The circles are decisions too (below) |
| `terminal` | `sitemap` "External Site" dashed boxes; `mobile-app-ux-journey` "PASS / PAYMENT PORTAL" | flow leaves the system |
| `note` | the numbered bullet annotations under every node in `mobile-app-ux-journey` and `HealthMes`; `sitemap`'s "Includes: • Campaign • Calendar" and "ACCESSIBLE AFTER TASK HAS BEEN PUBLISHED" | prose attached to a step or an edge. Load-bearing: in `mobile-app-ux-journey` the notes carry most of the actual UX reasoning |
| edge | all three | written `to` (below). Needs: a label (`"BUY / USE PASS"`), a style distinction for the `sitemap`'s dashed "accessible after" vs. solid navigation, and bidirectional (`sitemap` between Dashboard and Campaign). `siteflow-player-veronika-nagy` sights both. Its legend names three edge kinds, primary, secondary and menu flow, and its dashed secondary edges are the conditional ones ("if b"). Its edges are mostly unlabelled, so the line style alone carries the kind, which makes it content (§2), but the two references disagree on what the kinds are. Its bidirectional edges join Home Page and Gateway, and Queue (empty) and Queue (full). The last two needs wait for a verification target: neither (§6) draws them |

**In-place actions attach to states of a screen.** `mobile-app-ux-journey`'s circles
mark a user action that changes the screen in place, a toggle between views or a search
over the list, and its diamonds mark the choice that navigates. Each circle's label
already carries that difference ("TOGGLE BY …", "SEARCH …"), as the labels carry the
edge colours' mode (§4.1). It draws no state for a circle to lead to, so a circle is
written and drawn as a `decision`. Two other references draw the action as a change to
a state of the same screen. `site-flows-jason-kreider` badges each Dashboard with its
state (NORMAL, INCIDENT), and an "End Incident" pill sits on the edge from INCIDENT back
to NORMAL. `ever-accountable-sign-up` is a Figma prototype, its edges read from the
file's prototype data. Its radio button, plan toggle and field taps each lead to a frame
named "Screen | State". Neither marks the action itself apart from navigation:
`site-flows-jason-kreider` draws the same pill on "Edit member", which leads to another
screen. The target marks it, another state of the same screen. So if a construct
follows, it is a step with named states and an edge to a state `from:` its control, not
an `action` node. `ever-accountable-sign-up` also shows the cost of drawing each state
as a node. The gender screen's radio buttons take 11 edges between its states, each
state repeats the screen's back edge, and one state has no edge into it.

Two further facts the corpus forces:

**Edges may target an element inside a screen, not just the screen.** In
`mobile-app-ux-journey` and `HealthMes`, arrows originate from a specific button ("Reply
with voice" → the Voice Message screen) with a visible dot on that control. "This
control leads there" is what a screen-flow diagram is for, so the reference syntax needs
to address an element inside a screen. This is the one place Layer 2 reaches into Layer
1, and it must stay read-only: it addresses an element, it never modifies it. An edge
names a control by quoting its label, and a region or a text field by its `name:`; ADR-006 records that
choice and the alternatives.

**What may be addressed: any labelled control, as itself, and any named region.** The
edge leaves the control where the corpus draws its dot, whether the control sits in a
stack or along a row. Its position is measured by the browser when the flow page loads
(ADR-007); the routing spike computed positions instead, and could not place a control
along a row. A control with a neighbour on its right ("BUS" beside "RAIL") leaves by its
left side and passes under its screen, as `mobile-app-ux-journey` draws it, so the edge
does not seem to leave the neighbour. When the target is not below the screen, it leaves
by its top and passes over the screen, if that crosses less of what the screen draws
than going right does: a sidebar's search button would otherwise draw its edge over the
document beside it.

A region is left or entered by its side when nothing is beside it there. Otherwise it
is by its bottom edge, and the line runs down through the rest of the screen: an
editor between a sidebar and a preview has a neighbour on both sides. The line can
cross a long note under the screen, which stays readable.

A control inside an `accordion` or a `treeitem` that is not `open` is not drawn, so an
edge cannot name it, and the validator says what hides it. Where a drawn control has the
same label, the edge means that one.

A label found only in `x:` copies is not addressable, because the copies are N
elements with one source. The corpus's addressed list rows (`mobile-app-ux-journey`'s
"RAIL STATION / LINE #2", "BUS ROUTER #1") are distinct items an author writes out.

**Reuse of one screen at many points.** `sitemap` shows `2.0 Content` twice (once as a
node, once as a return target drawn as a circle) with an explicit "ACCESS VIA 1.0
Dashboard, 4.0 Calendar" annotation. So a step is a reference to a screen, and one
screen may be referenced by many steps, which the one-way dependency already gives us
for free. Within one flow, though, a node is defined once (below), so drawing it twice
is the open question in §7.

### 4.1 How a flow is written

Settled by writing both verification targets as source (`examples/acceptance/`).
Every construct is a node in Layer 1's grammar, `<type> ["label"] [props] [{ children
}]`, so the parser does not change for Layer 2.

```
flow "Notification" {
    stage {
        step "Long Look Reply" id:4 caption:"Custom Long Look Notifications" {
            note "User can swipe down and reply or dismiss"
            to "Voice Message" from:"Reply with voice"
        }
    }
}
```

**A file holds its screens and its flows.** The parser already reads several roots,
and one file compiles to one page. There is no import: a construct for screens in
other files waits for a file that is too large to work in.

**One flow or screen can be drawn alone, and the source does not say which.** The page
holds the whole file unless a view picks one flow or one screen (`--flow`, `--screen`).
A view is chosen when compiling, as the fidelity stop is (§5), because what to show
depends on the audience and not on the design. The whole file is checked either way. A
flow and a screen may share a name, so each type has its own option.

**A shorter journey is a second flow.** A flow's steps are references to screens, so a
journey through part of a large flow is written as its own small `flow` over the same
screens, and needs no construct. Its cost is that its edges are written again and can
drift from the main flow's. Rejected for now: picking steps out of a flow by name,
which has to decide what to draw for an edge that leads to a step not picked.

**An edge is a `to` node, a child of its source.** Its label names the target node;
`from:` names the control or region it leaves (ADR-006), and an edge without `from:`
leaves the whole node; `into:` does the same for where it ends; `label:` is drawn on
the edge. The source is the parent, so it is never
written twice.

**A node's label is its name, unique within the flow.** A step's name is the label of
the screen it shows, and that label is drawn as its caption. `caption:` draws other text
where the name has to differ. Both targets need it: `HealthMes`'s screens 3 and 4 are
different screens captioned alike, and `mobile-app-ux-journey` draws "SEARCH TRAIN
LINES" on two decisions that lead to different places. So some names are drawn nowhere.
ADR-006 counts that as a cost for a container's `name:`, because there it puts a flow
concern into a screen; here the name lives in the flow. `like:` names the other node, to
say the two are meant to look alike (§7).

**The grid is the stages, and rows are counted per column.** A `stage` is a column,
drawn with its label and `id:` as a header, or with none when it has neither
(`HealthMes` draws none). Its steps and terminals stack in its column; its decisions
stack in the gap before it, where `mobile-app-ux-journey` draws them. Each node takes
the next row in its own column, or the row `row:N` gives it, and nodes sharing a cell
stack in source order. Written this way, `mobile-app-ux-journey` needs `row:` on 7 of
its 32 nodes, each a diamond sharing a gap's cell with the circle above it. Rows are
not offset: `HealthMes` draws its last two screens straddling the row, and here they
take rows 1 and 2.

**A step carries its id and its notes as written.** `id:` is drawn as the badge
(`1A`, `5`); each bullet is one `note` child, in order. Both targets draw them under
the screen, after the badge and the caption, so the flow draws them there. The name
a screen draws over itself when rendered alone is not drawn in a flow, since the
caption takes its place.

**A step may show a part of a screen.** A desktop app often changes one region and
leaves the rest: a sidebar switches to search results, a find panel opens under a
document. Writing the whole screen again for each state repeats everything that did
not change, against §8's budget. So the part is written as a screen of its own and its
step says `part-of:"Main window"`, meaning the rest of that screen stays as it is. The
flow states the relation, so neither screen knows of the other (ADR-004). Where in the
screen the part goes is the step's `into:`, a region's name, drawn in the caption
("Part of Main window, in editor"). That is the one place a region's name is drawn,
since a reader of the page would otherwise need a `note` repeating it. Rejected:
drawing the whole screen with the part swapped in, which draws the large screen once
per state.

The part is drawn as wide as the region, so its controls fit as they do in the app. The
script sizes it when the page loads, before it measures any edge. A screen shown by two
flows is drawn in each, at the width that flow's step gives it. The part keeps the width
of any other screen when `into:` is not written or names a control by its label, when the
flow has no step for the whole screen, and when the part is drawn alone with `--screen`,
where no step says where it goes. A part with a `frame:` keeps its device's width.

**Two marks are not constructs.** `HealthMes`'s swipe gesture, on its edge from screen
3 to 4, is content, a trigger the reader needs: it is the edge's label, drawn as text
("Swipe up"), and the hand is not drawn, being one sighting. `mobile-app-ux-journey`'s
edge colours, one per transport mode, are appearance (§2): the decisions' labels
already carry the mode ("BROWSE BY STOPS & BUS ROUTES"), and an author never sets a
colour.

## 5. Fidelity: one knob, three stops

The corpus spans a wide fidelity range, which is a larger scope risk than the two-genre
question. `Restaurant-ui-ux` contains the same screens at two fidelities;
`modern-wireframe-design` implies real type and spacing; `sitemap-by-ed-moss` draws its
node screens as grey boxes with labels as bars.

The resolution: **the same source renders at any fidelity.** Fidelity selects a
stylesheet at the render stage. It never appears in the AST and never adds vocabulary.

| Stop | Corpus anchor | Rendering |
|---|---|---|
| `wire` | `sitemap-by-ed-moss`'s node screens | grey boxes, no real text (labels become bars); the one accent kept, as the sitemap keeps its publish pill. In a flow, screens are drawn as thumbnails while the flow's own text (stage headers, captions, notes, node names) stays real text at full size, as the sitemap's node names do. A thumbnail's scale is per `frame:` preset: a watch, whose canvas is half a phone's, is drawn at twice a phone's scale, as wide as its caption as `HealthMes` draws it. Tablet and desktop take a phone's scale until a flow drawn with one shows what it needs |
| `lofi` (default) | `iPad mini 8.3`, `Restaurant/Menu`; `ecommerce/*`, `pet-sitting/*` for images | real text, grey fills, image boxes as plain grey fills naming their content, icons as solid circles, avatars as plain discs, a single unbranded accent; a red suit's red is content, not accent |
| `mid` | `modern-wireframe-design` | type scale, spacing scale (the padding `padded` and each component stand for; a written `gap:` or `pad:` is the author's and stays), restrained palette, schematic charts; icons, avatars and images drawn as recognisable pictures; the main action and the current choice in a darker accent; three levels of depth, being the page, what is raised on it (cards, tiles, rows) and what floats over it (toasts, anchored cards); device details on the bezel: a home indicator on phone and tablet, window buttons on desktop, whose bar carries no address since `frame:desktop` is any window and not only a browser's |

Each stop answers its own question for an audience. `wire` shows a whole set of flows:
which screens there are and how they connect. `lofi` shows one journey: what each screen
says and does. `mid` shows one or two screens closely: what they would be like as a
product. So `mid` must show what a screen is faster than `lofi` does, and a rule that
only makes it prettier does not belong in it. Heading levels are the same at both, since
hierarchy is part of what `lofi` has to say.

`low-fidelity-wireframe-flow` is not a `wire` anchor despite its name: it draws real
text and numbers on slate fills, which no row above describes.

There is no `hi` stop. High-fidelity visual design (real photography, brand color,
custom type) is a design-tool job. The `mid` ceiling is the meaning of "moderately high
fidelity" in scope: it looks designed, not branded.

Canvas size is the one thing fidelity does not control. `frame:`/`size:` (§3.0) are
authored props that reach the AST, because a 375pt screen and a 1440pt screen are
different wireframes rather than the same wireframe drawn two ways; the bezel those
props select is drawn by the render stage, and each stop draws it at its own weight.

The `wire`/`lofi` distinction also does real work for Layer 2: flow diagrams at
`mobile-app-ux-journey` scale need their node screens rendered small and schematic,
where full text would be illegible anyway. The bars alone buy nothing; what `wire`
gives a flow is the smaller screen, which fits a large flow in one view while the
flow's text stays legible.

## 6. What this costs to build

Layer 1 additions are cheap because they are registry entries in the design
`architecture.md` already specifies: one entry each, feeding validation, rendering, and
docs. The `x:` repeat count is a parser addition, small and local.

Layer 2 has one new engineering problem: **Layer 1 leans on the browser's box model,
and that gives us nothing for arrows between arbitrary boxes.** Edges need absolute
positions and routed paths. Two ways:

- **Author-placed grid (recommended for v1).** The author declares stages and rows; the
  renderer places screens on that grid and routes orthogonal arrows. Deterministic, no
  layout engine, and it matches the corpus: all three Genre B references are built on a
  visible column grid, and `mobile-app-ux-journey`'s columns are literally named stages.
  `stage` therefore does double duty: a semantic grouping and the layout primitive.
- **Auto-layout.** A graph layout algorithm places nodes. Better for messy graphs,
  substantially more machinery, and a poor fit for a corpus that is already
  hand-gridded.

Sequencing follows from the one-way dependency: **finish Layer 1 first.** Layer 2 is
cheap only because screens are self-contained. Designing both at once is how flow
concerns leak into the screen tree and that cheapness is lost.

Two things this section supplies to the build:

**The four acceptance screens.** `ecommerce/03tea-selection-w-filter` (accordion state
+ chips + grid + repetition), `pet-sitting/03pet-sitters-list` (appbar + statusbar +
bottomnav + ratings + banner), `qs-grill-draft/card-phase-03` (`anchor:` +
`playingcard` + `stattile` + `toast`), and the top screen of `modern-wireframe-design`
(`table` + `chart` + `sidebar` + `listitem`). Between them they exercise most of §3;
the third verifies that the §3.7 additions hold up outside the reference they came
from. Layer 1 is expressible when all four are.

**The Layer-2 verification targets.** The `HealthMes` "Notification" flow reproduces
first, then `mobile-app-ux-journey`.

## 7. Open questions

- **Checking the `x:` canonical form.** §3.5 says identical sibling subtrees are
  written with `x:`. Nothing enforces it: the validator checks one node at a time, and
  comparing siblings for identity is a linter's job, and there is none. `--format`
  (`src/format.js`) changes only layout. Three or more identical siblings is a likely threshold for a suggestion.
- **Teaching graph discipline.** A flow is a graph, and an author coming from a drawing
  tool may draw one node twice to keep a path short and readable: `sitemap`'s second
  `2.0 Content`. §4.1 already prevents the copy, since names are unique. The
  direction, to settle once Layer 2 is built: keep the graph the model, and give the
  author back the layout a copy bought with a *reference* mark, an explicit pointer to
  the one node drawn where the author wants it, as `sitemap` draws its circle
  ("ACCESS VIA 1.0 Dashboard, 4.0 Calendar"). Distinct nodes drawing the same text are
  a different case and stay legal (`mobile-app-ux-journey`'s two "SEARCH TRAIN LINES"
  lead to different places). The validator warns on a node that draws an earlier
  node's text, asking whether they are one node, unless its `like:` names a node that
  draws the same text. The intended pairs carry `like:`, so the warnings left on
  `mobile-app-ux-journey` are its copy errors: the second "FIND LOCAL OFFERS", and
  screens 5A and 5B captioned "Rail Mode Landing" like 2A. The reference mark is not
  built. Asking authors to think in graphs is in keeping with a language that
  already rejects their colours, and it pays for itself in §8's objective: "what leads
  to Trip Details?" has an answer only where each node exists once.
- **Edges that skip a column.** `mobile-app-ux-journey`'s long edges turned out long
  only vertically: written with decisions in the gaps (§4.1), every edge lands in the
  next column or in its own, and none crosses a stage. Edges that cross one gap each
  take a lane of it, so they do not merge into one trunk; what is left are crossings
  where one control's edge passes another's lane, which the reference draws too. A
  label moves along its own edge to where it covers the least: in a gap between very
  small screens no place may be clear. An
  edge to a node two or more columns on is still drawn straight across the columns
  between, through whatever sits there. No target has one; routing it around nodes
  waits for a flow that does. An edge back to an earlier column passes under the
  columns between, since a loop from a flow's last screen to its first is common.
- **`appbar` vs `navbar`.** Both are "bar at the top with navigation". Kept separate
  because their content differs structurally (back-arrow + centred title vs. logo +
  link row + search) and the corpus never mixes them. If the registry entries end up
  near-identical, merge them behind a prop.
- **Are temporal sequences in scope?** §3.7's two `qs-grill-draft` sequences are one
  screen at successive points in a turn. The frames themselves need no new vocabulary
  (§3.6 state flags cover them); what has no home is their order. Three ways out: leave
  it, so a sequence is N screens an author names `-01`…`-05`, and the DSL says nothing;
  extend Layer 2 with a sequence edge kind distinct from navigation, which reopens the
  §2 "No motion" non-goal; or rule it out as animation and close the question.
  Unresolved, and it wants a second Genre C reference before committing.
- **The `mid` fidelity stop has one anchor.** `modern-wireframe-design` is the only
  reference at that level. It is built on that one; a second reference at that level
  revisits its rendering rules. `blogger-finance-dashboard` does not count, being
  branded, above §5's ceiling.
- **Naming and reusing a subtree.** The next lever after `x:` if a screen ever blows the
  §8 budget: define a subtree once, reference it by name. Deferred because it adds a
  binding construct to a language that currently has none, which is a real cost against
  §8's readability half. `pet-sitting/03` is the only screen to fail the budget (§8),
  and naming would not save it: its nine cards differ in content, so each reference
  would still carry its own name and rating.
- **A caption that is a step's name is not read as one.** A `step` shows its name as
  its caption unless `caption:` gives another, and §8's legibility measurement found a
  reader counting only the explicit ones: asked which journey screens are captioned
  "Rail Mode Landing", it named 5A and 5B and missed 2A. Whether the source should say
  more, or the reader is expected to know the default, is open.

## 8. The machine-workflow objective, and its budget

The preceding sections derive vocabulary from the corpus. This one states the goal that
vocabulary is also accountable to, because a design can satisfy every section above and
still fail it.

**The objective.** A screen in this DSL should be more structured than an ASCII-art
wireframe and cheaper than a screenshot, so that token-based machine-assisted workflows
(an LLM agent reading, writing, and revising designs) can work in the source rather than
in images.

The structural half is won by construction: ASCII art has no parse target, so it cannot
be validated, diffed by component, or queried for what a screen contains. A typed tree
over a registry vocabulary can be all three, and `chip selected` encodes a fact no
character grid can.

**The budget.** A corpus Genre A screen's source should cost **fewer tokens than a
screenshot of the same screen** legible enough for an agent to read its labels. A screen
at or above its screenshot's cost is a scope signal.

The budget is a ratio rather than a fixed count because a fixed count depends on which
tokenizer measures it: Claude's counts this syntax about 1.5 times higher than OpenAI's
`tiktoken`. Measured, every screen but one passes:

| Screen | Canvas | Source | Screenshot | Ratio |
|---|---|---|---|---|
| `pet-sitting/03` | 375x986 | 739 | ~490 | 1.5 |
| `pet-sitting/01`,`02`,`04`,`06`,`07`,`08` | 375 wide | 104 to 531 | ~410 to ~660 | 0.25 to 0.82 |
| `ecommerce/03` | 1440x2567 | 985 | ~1,600 | 0.6 |
| `qs-grill-draft/card-phase-03` | 1440x937 | 548 | ~1,600 | 0.3 |
| `modern-wireframe-design`, top screen | 1440x1022 | 1,102 | ~1,600 | 0.7 |

How these were measured, so later screens are measured the same way. **Source:** the
`.ui` file with comment lines removed, counted with Claude's own tokenizer as the
difference in reported input tokens between one fixed prompt sent alone and with the
file appended (`claude -p --output-format json` reports them). **Screenshot:** the
screen at its `frame:` width at 1x (§3.0), with the height scaled from the reference
image, priced with Anthropic's published image sizing, roughly width x height / 750.
The 1x canvas is the cheapest screenshot an agent can still read (`pet-sitting/03` at
375 wide is legible down to its "(1,204 reviews)" captions), so it is the image the
source competes with. A higher-resolution capture changes nothing: the API scales any
image above about 1.15 megapixels down, which caps every desktop screen near 1,600.

Two things the numbers say. **Dense grids of distinct tiles are where the budget
breaks.** Source grows with the number of elements and the screenshot with the area, so
a screen packing many small tiles, each with its own content, pays the most source per
pixel. `pet-sitting/03`'s nine sitter tiles, each about 110 pixels wide, are that case
and the one screen over budget; `pet-sitting/04` and `07`, whose repeated cards are
larger, sit near 0.8. It is not the phone vocabulary, since the other phone screens
pass, and `x:` cannot help, because the tiles differ in content (§3.5). **Indentation is
about an eighth of a screen's cost** (985 against 865 unindented for `ecommerce/03`),
and it stays, for the readability reason the next paragraph gives.

**Flows** are measured the same way, against the same ratio, though the budget is
written for screens. With no compiled flow page yet, the screenshot is the reference
itself: the flow's region, at the smallest scale where its smallest labels still read.

| Flow | Image | Source | Screenshot | Ratio |
|---|---|---|---|---|
| HealthMes "Notification" | 788x364, 0.2 of the reference | 774 | ~380 | 2.0 |
| `mobile-app-ux-journey` | 1459x951, 0.5 of the reference | 4,098 | ~1,850 | 2.2 |

Both are over, at about twice the image. The source is the whole file, screens and flow.
The screens alone sit near or under the image (414 for HealthMes's six watch screens,
about 1,310 for the journey's ten phones), so the flow block is what tips it: 360 and
2,784 tokens. In the journey's flow block, the 41 edges cost 1,044, about 25 each,
because each quotes a whole node name and the decisions' names are long; the 29 notes
cost 680, where the image prints the same sentences in small type priced by area. The
journey's image cannot go cheaper: at the API's 1.15 megapixel cap (~1,530) its notes no
longer read.

**Against other formats.** The image is not the only thing a source competes with: an
agent can also be handed drawing exports and other diagram languages as text. Four items
were each written in the formats that can beat Cyanotype on some axis, and each version
was asked ten questions with known answers; `measure/legibility/README.md` holds the
method, the questions, the grades, and what each version leaves out. Tokens are counted
by Sonnet, which also answered, so they differ from the counts above by a few. Each
cell is tokens, then right answers out of those asked:

| Format | HealthMes "Notification" | `mobile-app-ux-journey` | `pet-sitting/03` | `card-phase-03` |
|---|---|---|---|---|
| Cyanotype | 782, 45/45 | 4,167, 45/50 | 739, 10/10 * | 548, 10/10 * |
| Mermaid (flows), Salt (screens) | 543, 45/45 | 3,622, 50/50 | 682, 10/10 * | 608, 10/10 * |
| draw.io XML | 12,818, 45/45 | 34,112, 49/50 | 10,150, 10/10 * | 7,002, 10/10 * |
| Excalidraw JSON | 38,727, 45/45 | 123,229, 48/50 | 28,378, 10/10 * | 19,339, 10/10 * |
| Figma SVG, text kept as text | 9,440, 7/9 * | 56,200, 8/10 * | 10,340, 10/10 * | 8,393, 10/10 * |
| Reference image | 380, 45/45 | 1,805, 8/10 * | 507, 9/10 * | 1,771, 10/10 * |

Each question was asked five times, except in the cells marked *, asked once to save
usage. HealthMes has nine questions: a tenth, on the gesture between screens 3 and 4, was
dropped because the reference contradicts itself there.

Three things the table says. **The text languages are cheap and read well, and these
questions do not separate them.** Cyanotype, Mermaid and Salt cost within a third of
each other on the same item and score at or near full marks; Mermaid is the cheapest for
flows, since it draws no screen layout, which no flow question asked about. **The
drawing formats cost 8 to 50 times the Cyanotype source and buy no accuracy.** draw.io
runs 8 to 16 times, Figma SVG 12 to 15, Excalidraw 30 to 50, because each element
carries its position, size and style whether or not it means anything; their misses are
misread arrows, rows and captions. **The image is the cheapest version and misreads
flows:** the journey's image missed one of SEARCH's two targets and read the wrong row
on 2A.

Cyanotype's one miss is the journey's "which screens are captioned 'Rail Mode Landing'?",
wrong five times of five: the answer named 5A and 5B, which carry `caption:`, and left
out 2A, whose caption is its step name. Mermaid, which prints each caption as a subgraph
title, scored five of five. §7 holds the question it raises.

**What earns the margin.** Terse syntax does not: abbreviating keywords or adding
punctuation-dense forms trades away the readability that lets an agent write the
language, and tokenizers do not reward it proportionally. The savings come from what is
not said:

- **§2's no-per-element-styling rule is the largest single win.** Every refused
  `color:`/`padding:` is a token never spent, and it is why a screen stays in the
  hundreds rather than approaching the image it replaces.
- **§3.5's `x:` serves this objective as well as authoring convenience.**
  `ecommerce/02`'s 16 product cards spelled out individually would land in the same
  order of magnitude as the screenshot. The repeat count is what keeps repetitive
  screens inside the budget.
- **Visual density the renderer can derive costs zero source tokens.** §2's
  derivability test is the mechanism, and this objective is the second reason to hold
  it: `row of cards` plus a render-stage arc is cheaper than any notation for the arc.
- **ADR-004's one-way layering is a context-window property too.** An agent reasoning
  about one screen never has to load the flow that references it.

**What the budget does not cover.** A screen whose content is irreducibly visual cannot
be described more cheaply than shown. §3.2's `chart` already concedes this boundary by
rendering schematically and never plotting data. The claim is *cheaper than an image for
structural questions*. Layout questions that need real measurements (does this fit, is
the CTA above the fold) are ones §2 deliberately discards the information to answer.
§3.8's size classes win back the relative-magnitude half of that at one token per
element; the absolute half stays out of reach by design.