# Cyanotype

A text-based DSL for authoring **static** UI/UX wireframes. Write a concise description of a screen, or of how screens lead to one another, and compile it to a standalone HTML page. The point is quick, readable wireframes that live in version control, whatever they look like.

> The **static** here means not dynamically interactive. The interactions among screens can be competently expressed, by static arrows with clear endpoints.

*Cyanotype* is the photographic process that made blueprints. Like a blueprint, a wireframe here is cheap to make and plainly provisional, so no reader mistakes it for the finished design.

<p align="center">
<img src="./docs/publishable/preview.jpg" alt="Preview" width="400">
</p>

**Code example**

As a simple example, this
```
screen "Login" {
    column padded gap:16 {
        text "Welcome back" size:xl
        text "Sign in to continue" size:sm
        input placeholder:"Email"
        input placeholder:"Password"
        row gap:8 justify:flex-end {
            button "Cancel"
            button "Sign in" variant:primary
        }
        text "Forgot password?" size:sm
    }
}
```

compiles to a phone-width login card, with its two buttons aligned right and "Sign in" as the primary action.

To try it quickly, open the [playground](https://eeriea.github.io/cyanotype/). It compiles the source as you type, and Copy link turns a source into a URL you can paste into an issue or a chat. Its Structure tab outlines the source and describes the type at the caret. Its Graph tab draws each flow as a plain graph of its nodes and edges.

## Quick start

Requires [Node](https://nodejs.org) (tested on v24). There are no dependencies (no `npm install` needed).

Cyanotype is not on npm yet. If you would rather install it from there, [open an issue](https://github.com/eerieA/cyanotype/issues) and I will publish it.

Until then, another project can install it from GitHub, pinned to a release tag:

```bash
npm install --save-dev github:eerieA/cyanotype#<realease-tag>
npx cyanotype screen.ui build/screen.html
```

```bash
mkdir -p build

# compile a screen (writes build/login.html)
node src/cli.js examples/login.ui build/login.html

# or print the HTML to stdout
node src/cli.js examples/login.ui
```

Open the emitted `.html` in any browser to see the wireframe.

A file that holds a `flow` compiles to a flow diagram instead. Its screens are laid out in columns, with an edge from a control to the screen it leads to. `examples/reply-with-voice.ui` defines two screens and this flow between them:

```
flow "Notification" {
    stage {
        step "Long Look Reply" {
            to "Voice Message" from:"Reply with voice"
        }
    }
    stage {
        step "Voice Message"
    }
}
```

```bash
node src/cli.js examples/reply-with-voice.ui build/reply-with-voice.html
```

`--fidelity` picks how finished the same source looks.

- `wire` draws text as grey bars, and shrinks the screens in a flow.
- `lofi`, the default, draws real text on grey fills.
- `mid` draws icons, avatars and images as pictures, and adds depth, wider type and spacing, and a restrained palette.

```bash
node src/cli.js --fidelity mid examples/login.ui build/login.mid.html
```

`--flow` or `--screen` draws one flow or screen of the file by its name, instead of everything in it. To show a shorter journey through a large flow, write it as a second `flow` over the same screens.

```bash
node src/cli.js --screen "Reset password" --fidelity mid examples/password-reset.ui build/reset.html
```

`--format` indents a source for reading, and `--minify` strips its indentation and blank lines, which saves an LLM agent roughly a tenth of the tokens. Both keep comments and change nothing in what the source draws. They print to stdout, or write to an output path, which may be the input itself.

```bash
node src/cli.js --minify examples/login.ui build/login.min.ui
node src/cli.js --format build/login.min.ui build/login.min.ui
```

## The language

A node is its type, then on the same line its label, props and flags, then its children in braces. [docs/dsl-reference.md](docs/dsl-reference.md) is the reference for syntax, types and their defaults, and examples where necessary. It is generated from the component registry.

## What Cyanotype asks of you

For a balance between conciseness and expressiveness, this language makes some choices for you, and raises errors if you write against them. Each is listed with reasons; for more, see [component-scope.md](docs/engineering/component-scope.md) §2.

- **Elements say what they are.** There are no styling props such as colour or font. It focuses on elements and actions, such as `button variant:primary` as the main action on a screen.
- **A flow is a graph.** As graphs in basic graph theory. Each node exists once in a flow; this DSL strongly prefer each be under a unique name.  
Two different nodes may still draw the same text, with `caption:`. The validator then warns that they may be one node, unless one names the other with `like:`.
- **Flows are made of screens.** A flow's nodes are screens, decisions and terminals. This DSL does not take care of swimlanes and data stores (a flowchart tool is recommended for those).
- **Static.** Each screen shows one state. Two states of one screen are two screens differing by a flag, such as `open` or `selected`. Where only a part changes, such as a panel opening, write that part as its own screen and give its step `part-of:`, so the rest is not repeated ([`examples/find-in-note.ui`](examples/find-in-note.ui)).
- **Placeholders.** `x:3` means "and more like these", and `varies` makes each copy show a different example value. A chart is a schematic shape whose text an author writes.

## How it works

```
.ui source  →  parser  →  AST  →  validator  →  renderer  →  HTML/CSS
```

- **`src/parser.js`** - tokenizes and parses the brace grammar into an AST (`{ type, label, props, children }`). It handles syntax only.
- **`src/components/registry.js`** - one entry per type. An entry says what the type takes and how it renders, and carries its documentation.
- **`src/validate.js`** - checks the AST against the registry, catching problems such as an unknown prop or a bad value, and reports each one with its source line.
- **`src/renderer.js`** - walks the AST and emits a standalone HTML document. Containers become flexbox or grid. The fidelity stop selects the stylesheet, and the markup is the same for any stop. The stops' stylesheets are in `src/components/theme.css.js`, and `src/components/style.js` holds the helpers and values the entries and stylesheets share.
- **`src/flow/`** - flows. `vocabulary.js` holds the flow's node types, which the same validator checks. `validate.js` resolves the names, such as the screen a step shows and the node an edge leads to. `page.js` lays the flow out as a grid of rendered screens. `draw.js` runs in the browser, finds where each control landed and draws the edges.
- **`src/docs-gen.js`** - writes `docs/dsl-reference.md` from the registry and the flow vocabulary. `node src/docs-gen.js --check` exits non-zero when the committed reference is out of date.
- **`src/compile.js`** - wires them together: source in, diagnostics and HTML out. The CLI, the playground and docs-gen all call it.
- **`src/view.js`** - picks the one flow or screen to draw when `--flow` or `--screen` names it.
- **`src/format.js`** - lays a source out again for `--format` and `--minify`.
- **`src/cli.js`** - the command line around `compile.js` and `format.js`.

The AST shape is the contract between the stages.

For the design and the decisions behind it, read [docs/engineering/architecture.md](docs/engineering/architecture.md).

## Reading cost for agents

A Cyanotype file is meant to be cheap for an LLM agent to read, and read correctly. It costs about what Mermaid and PlantUML Salt cost, and like them it scores at or near full marks on fixed questions about the design. That was measured on two flows and two screens from the reference set, each also written in the other formats. draw.io, Excalidraw and Figma SVG exports cost 8 to 50 times as much and score no better. Mermaid and Salt are cheaper on some items. The method and the full results are in [`docs/engineering/component-scope.md` §8](docs/engineering/component-scope.md) and [`measure/legibility/`](measure/legibility/).

Here is one small flow, [`examples/password-reset.ui`](examples/password-reset.ui), drawn in six formats. This is just for a quick glance. For full comparison we still recommend reading the measure report mentioned above.

| Format | Tokens | Source | Render |
|---|---|---|---|
| Cyanotype | 402 | [`.ui`](examples/password-reset.ui) | <a href="docs/format-comparison/password-reset.cyanotype.png"><img src="docs/format-comparison/password-reset.cyanotype.png" width="360"></a> |
| Mermaid | 339 | [`.mmd`](docs/format-comparison/password-reset.mmd) | <a href="docs/format-comparison/password-reset.mermaid.png"><img src="docs/format-comparison/password-reset.mermaid.png" width="360"></a> |
| PlantUML, Salt screens in an activity diagram | 298 | [`.puml`](docs/format-comparison/password-reset.puml) | <a href="docs/format-comparison/password-reset.plantuml.png"><img src="docs/format-comparison/password-reset.plantuml.png" width="360"></a> |
| draw.io | 3,788 | [`.drawio`](docs/format-comparison/password-reset.drawio) | <a href="docs/format-comparison/password-reset.drawio.png"><img src="docs/format-comparison/password-reset.drawio.png" width="360"></a> |
| Excalidraw | 13,311 | [`.excalidraw`](docs/format-comparison/password-reset.excalidraw) | <a href="docs/format-comparison/password-reset.excalidraw.png"><img src="docs/format-comparison/password-reset.excalidraw.png" width="360"></a> |
| Figma, exported as SVG with text kept as text | 2,912 | [`.svg`](docs/format-comparison/password-reset.figma.svg) | <a href="docs/format-comparison/password-reset.figma.png"><img src="docs/format-comparison/password-reset.figma.png" width="360"></a> |

## Development

`npm test` runs the smoke test, `test/smoke.mjs`. It compiles examples at every fidelity stop, holds `examples/login.ui`'s markup to `examples/login.body.html`, checks each flow page's edges in a headless browser, checks that `--flow` and `--screen` each draw only what they name, holds the playground to the CLI's output, checks that its Graph tab draws every node and edge, confirms that broken sources fail with their line, and checks that `docs/dsl-reference.md` is current.

The checks are in groups that run several at once. To run only some, name them, with a stop if you want just one: `npm test -- format` or `npm test -- edges:wire`. The groups are listed in `GROUPS` in `test/smoke.mjs`, and each writes into its own folder under `build/smoke/`.

The flow and playground checks and the screenshot command need Chrome or Edge. The scripts look in the usual install locations; if yours is elsewhere, set `CYANOTYPE_BROWSER` to its path.

`scripts/driver.mjs` compiles a source into `build/`, and can screenshot the result. For example:

```bash
node scripts/driver.mjs compile examples/login.ui   # build/login.html
node scripts/driver.mjs shot examples/login.ui      # build/login.png
```

Both take `--fidelity` as the CLI does.

`scripts/build-playground.mjs` builds the playground into `build/playground/`. It bundles the compiler and the examples into one `cyanotype.js`. It needs Node 20.12 or later.

```bash
node scripts/build-playground.mjs   # then open build/playground/index.html
```

On each push to `main`, `.github/workflows/playground.yml` runs `npm test`, builds the playground, and publishes it to GitHub Pages.

## Layout

| Path | Contents |
|---|---|
| `src/` | `cli.js`, `parser.js`, `validate.js`, `renderer.js`, `docs-gen.js` |
| `src/components/` | `registry.js` (the vocabulary), `style.js`, `theme.css.js` |
| `src/flow/` | `vocabulary.js`, `validate.js`, `page.js`, `draw.js` |
| `scripts/` | `driver.mjs`, to compile and screenshot a source. `build-playground.mjs`, to build the playground. |
| `playground/` | The playground's page: `index.html`, `playground.css`, `playground.js`, and `compile.js`, the entry point its bundle exposes. |
| `test/` | `smoke.mjs`, run by `npm test` |
| `examples/` | Sample sources. `acceptance/` holds screens and flows written from the reference corpus. |
| `docs/dsl-reference.md` | The language reference (generated). |
| `docs/engineering/` | `architecture.md`, `architecture-decisions.md`, `component-scope.md`, `deferred-features.md` |
| `docs/references/` | `source-links.md`, links to the reference corpus. That file explains why the third-party images themselves are not redistributed. |
| `build/` | Compiler output, and the built playground in `build/playground/` (git-ignored). |

## License

[MIT](LICENSE)
