# Legibility measurement

How legible a design is to an agent, format by format: each item is written in several
formats, an agent answers fixed questions about each version, and each version gets an
accuracy beside its token cost. `docs/engineering/component-scope.md` §8 holds the
results and says how a token cost is measured.

## The set

| Item | Version in Cyanotype | Why it is in the set |
|---|---|---|
| `healthmes-notification` | `examples/acceptance/healthmes-notification.ui` | Flow target, small |
| `mobile-app-ux-journey` | `examples/acceptance/mobile-app-ux-journey.ui` | Flow target, large, with decisions |
| `pet-sitters-list` | `examples/acceptance/pet-sitters-list.ui` | Dense screen, the one over the §8 budget |
| `card-phase-03` | `examples/acceptance/card-phase-03.ui` | Sparse screen, the lowest §8 ratio |

Each item's folder holds its questions, its grades and every version but two: the
Cyanotype one, which stays in `examples/acceptance/`, and the Figma export, which stays
with the reference images in `docs/references/`.

## Questions

`questions.json` lists the questions for each item, ten at first, each with its answer
(`a`). An answer that is a list is a set, and every member is needed. The questions and answers were
written from the reference images, not from any version, so no question is fitted to
one format. Where the reference and a version disagree, the reference is the answer,
including the reference's own copy errors.

A question the reference contradicts itself on is dropped rather than replaced, and
`score.mjs` skips its answers. HealthMes's "what does the user do to get from screen 3
to screen 4?" is dropped: the reference draws a swipe up between the two, and screen 4's
note says "User can swipe down". Every version that drew the glyph was read as a swipe
down, the reference image included.

## Asking

```bash
node measure/legibility/ask.mjs <version file> measure/legibility/<item>/questions.json
```

Each question is asked five times, by Sonnet, in a fresh session with no tools, in an
empty directory, with the version and nothing else: no description of the format. A
`.png` version is sent as an image. The raw answers go to
`build/legibility/<item>/<version>.json`.

To save usage, some versions were asked once each (`--times 1`) instead of five times.
An accuracy over one ask is noisier, so §8 gives each accuracy with its number of asks.

```bash
node measure/cost.mjs <file>
```

prints a version's token cost, measured as `docs/engineering/component-scope.md` §8
measures a source, for an image as for text.

The images are the reference images at the size §8 prices them: the flows' regions at
0.2 (HealthMes) and 0.5 (the journey) of the reference, and the screens at their
`frame:` width. They are made from `docs/references/` and kept in
`build/legibility/images/`, so they are never committed.

## Scoring

```bash
node measure/legibility/score.mjs <item> <version file name>
```

An answer is right when it names the same things as the key, under whatever name the
version gives them. "Long Look Reply" is the reference's screen 4, and extra
explanation around a right answer costs nothing. That takes judgment, which a string
match cannot do, so a person grades each distinct answer once in the item's
`grades.json`, and the script counts. Answers repeat across the five asks, so the
distinct ones are few.

A set answer is all or nothing. While `healthmes-notification.ui` wrote Templates'
Cancel as `text` (see the corrections below), "which screens have a Cancel control?"
was answered "Voice Message" five times. Partial credit would have scored that half
right and hidden the miss the question exists to catch.

"Not shown" is wrong, and is counted apart from the other wrong answers. A format that
leaves a fact out and one that misleads score the same, but are not the same failure.

## Versions

Each version is checked against the reference. Where it disagrees, it is corrected and
re-asked, however the disagreement was found, and the correction is listed here. A
version that agrees with the reference is never changed to suit a question.

- `healthmes-notification.ui`: Templates' Cancel, which the reference draws as the
  watch's dismiss control, was `text` and is a `button`.
- HealthMes's Figma SVG, before it was asked: Templates' Cancel, the swipe glyph and the
  watch frames were missing, and "Title string", "tempates" and the "Notification"
  heading differed from the reference. All were redrawn to match.
- `pet-sitters-list`'s Figma SVG, before it was asked: Anders read "(0 reviews)" and
  "☆ no rating /5", where the reference has "0 reviews" and no "/5".

What each version leaves out:

| Item | Version | Left out |
|---|---|---|
| `healthmes-notification` | Cyanotype | The swipe glyph between screens 3 and 4, as an edge label |
| `healthmes-notification` | Mermaid | The watch frame; the layout inside each screen; the swipe glyph, as an edge label |
| `healthmes-notification` | Excalidraw, draw.io | Nothing |
| `healthmes-notification` | Figma SVG | The watches' crowns |
| `healthmes-notification` | Image | Nothing |
| `mobile-app-ux-journey` | Cyanotype | The phones' navigation dots; the maps' pins and routes; the colours that tell rail from bus |
| `mobile-app-ux-journey` | Mermaid | The phone frames; the layout inside each screen; the navigation dots; the maps' contents; the colours |
| `mobile-app-ux-journey` | Excalidraw, draw.io | The phones' navigation dots; the maps' pins and routes |
| `mobile-app-ux-journey` | Figma SVG | The colours that tell rail from bus; the title |
| `mobile-app-ux-journey` | Image | Nothing |
| `pet-sitters-list` | Cyanotype | The tiles' two fills; the names' two weights |
| `pet-sitters-list` | PlantUML Salt | The tiles' two fills; the PETS and SITTERS icons |
| `pet-sitters-list` | Excalidraw, draw.io | The avatar rings' shades |
| `pet-sitters-list` | Figma SVG | The tiles' two fills; the names' two weights; the avatar rings' shades |
| `pet-sitters-list` | Image | Nothing |
| `card-phase-03` | Cyanotype | The hand's tilt; the messages' bold italic |
| `card-phase-03` | PlantUML Salt | The table and the dish; the hand's tilt and overlap; the selection outline, as checkboxes |
| `card-phase-03` | Excalidraw, draw.io | The hand's tilt; the messages' bold italic; the toast's shadow |
| `card-phase-03` | Figma SVG | The messages' bullets and bold |
| `card-phase-03` | Image | Nothing |
