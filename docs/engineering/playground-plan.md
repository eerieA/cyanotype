# Playground plan

The sequencing document for the browser playground: what gets built, in what order,
and what counts as done for each step. Retire it once v1 is deployed; the v2 section
then moves into a plan of its own when v2 starts.

## 1. What the playground is

A single static web page. A visitor types Cyanotype source on the left and sees the
compiled wireframe on the right, with nothing to install and no server behind it. Its
job is to let someone try the language before deciding to install it, and to give
authors a link they can paste into an issue or a chat.

It is a separate tool on top of the pipeline, not a change to it. It calls the same
stages the CLI calls, in the same order (`src/cli.js`, `main`), and renders exactly
what the CLI would write.

Out of scope: direct manipulation of the preview, PNG or SVG export (the browser's own
screenshot and print cover it), accounts, server-side saving, and collaboration.

## 2. Decisions

- **Same repo, under `playground/`.** The playground must track the language exactly,
  and a separate repo would pin some older version of the core and need a second step
  on every language change. It also lets `npm test` catch a core change that breaks
  the playground. The `files` list in `package.json` already keeps it out of the
  installed package. Split it out with `git subtree split --prefix=playground` if it
  ever grows its own dependency tree or its own contributors.
- **Built in CI, not committed.** The bundle is generated from `src/`, so a committed
  copy could drift from it. The build writes to `build/playground/`, which `.gitignore`
  already covers.
- **No bundler dependency.** `src/` is CommonJS with no dependencies, so a short build
  script can wrap each module in a function behind a small `require` shim. The shim
  resolves a path with or without `.js`, since `theme.css.js` is required as
  `./components/theme.css`.
- **A plain `<textarea>` editor in v1.** No highlighting, no dependencies. The rest of
  the page does not depend on which editor it uses, so v2 can swap it.
- **The preview is an `<iframe srcdoc>`.** The compiled output is a complete HTML
  document with its own stylesheet, and a flow page runs `drawFlows` on load
  (`src/flow/page.js`). An iframe keeps that stylesheet off the playground's own page
  and lets the edges draw exactly as they do in a compiled file.
- **Hosted on GitHub Pages**, deployed by a GitHub Actions workflow in this repo. Any
  static host would do; Pages needs no account beyond the one the repo already has.

## 3. v1 steps

Each step builds on the one before it. The first two touch no page code, so the page
starts on a bundle already known to match the CLI.

### Step 1: parser errors carry their line

The validator returns diagnostics as `{ line, message, warning }`, but the parser
throws, with the line only inside the message text (`src/parser.js`). Give each thrown
error a `line` property so the playground can point at it without reading the number
back out of the text. The message stays as it is.

Done when: `npm test` passes, and the CLI's output on each broken source is unchanged.

### Step 2: the browser bundle

`scripts/build-playground.mjs` writes `build/playground/`:

- `cyanotype.js`: the modules the CLI uses, behind the `require` shim, exposing one
  `compile(source, fidelity)` that returns `{ html, diagnostics }`. A parser error
  becomes one diagnostic, and `html` is null when any diagnostic is an error, matching
  the CLI's refusal to render.
- every source under `examples/`, packed into the same file for the example picker.
- the page's own files, copied from `playground/`.

Done when: the smoke test compiles every example at every fidelity stop through the
bundle, and the HTML matches the CLI's byte for byte.

### Step 3: the page shell

`playground/index.html`, `playground.css`, `playground.js`:

- the editor on the left, with a line-number gutter that scrolls with it, and the
  preview iframe on the right. Below a narrow width the panes stack.
- Tab inserts four spaces, the indent the examples use. Escape, then Tab, moves focus
  on, so a keyboard user is never trapped in the editor.
- a toolbar with the fidelity switch (`wire`, `lofi`, `mid`).
- the preview recompiles about 300 ms after typing stops. A flow page scrolls inside
  the iframe, since its screens sit side by side.
- the textarea and the iframe each carry an accessible name.

Done when: the built page opens from `build/playground/index.html`, and typing a
source renders it at each stop.

### Step 4: diagnostics

A list below the editor shows each error and warning with its line. Clicking one puts
the cursor on that line and scrolls it into view. While the source has errors, the
last good render stays in the preview, dimmed, so the preview does not blank out on
every half-typed line.

Done when: each broken source the smoke test uses shows its error at the line the CLI
reports.

### Step 5: examples, share links, autosave, download

- **Example picker**: loads any bundled example into the editor.
- **Copy link**: compresses the source with the browser's `CompressionStream`, encodes
  it into the URL hash with the fidelity stop, and copies the URL. Opening the link
  restores both. No server is involved.
- **Autosave**: the source is kept in `localStorage` as it changes.
- **Download .html**: saves the current render as a standalone file, the same one the
  CLI would write.

On load, a source in the hash wins over the autosaved one, which wins over the default
example. A shared link always shows what its sender meant.

Done when: a copied link opened in a fresh browser profile shows the same source, at
the same stop.

### Step 6: smoke test coverage

The smoke test already drives headless Chrome with `--dump-dom`. Share links make the
playground testable the same way: build it, open `index.html` with a source in the
hash, and read the dumped page. The iframe's `srcdoc` is in the parent document, so the
test can compare it with the CLI's output, and the diagnostics list is there too.

Checks:

- a valid screen and a valid flow each render, matching the CLI.
- a broken source lists its error at the right line, and the preview is dimmed.

Done when: `npm test` builds the playground and runs these checks.

### Step 7: deploy

`.github/workflows/playground.yml`, on each push to `main`: run `npm test`, then the
build script, then publish `build/playground/` to Pages. A failing test stops the
deploy, so the public page never runs a broken build. The smoke test finds Chrome at
`/usr/bin/google-chrome` on GitHub's Ubuntu runners.

One manual step: in the repo's settings, set the Pages source to GitHub Actions.

Done when: the push that adds the workflow deploys, and the public URL works.

### Step 8: docs

- `README.md`: a playground link near the top, and a `playground/` row in the layout
  table. The build script goes under Development.
- `docs/engineering/architecture.md` §6: reword "No live editor / watch mode" to say a
  playground sits on top of the pipeline, while the language architecture itself stays
  free of any editor concern.

## 4. v2

- Swap the textarea for CodeMirror 6, which adds syntax highlighting and a lint gutter
  fed by the same diagnostics.
- Autocomplete and hover docs, generated from the registry, which already holds each
  type's props and documentation (`src/components/registry.js`).
