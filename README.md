# cyanotype

A text-based DSL for authoring static UI/UX wireframes. Write a concise description of a screen and compile it to a standalone HTML page — no motion, no runtime, no dependencies. The point is fast, readable, versionable wireframes regardless of visual appeals.

*Cyanotype* is the photographic process that gave us the blueprint: cheap to make, nicely provisional, and hard to be confused with the finished building.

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

compiles to a phone-width login card: an "xl" heading, two inputs stacked, and a right-aligned button row with a primary "Sign in".

## Quick start

Requires [Node](https://nodejs.org) (tested on v24). No `npm install` — zero dependencies.

```bash
# compile a .ui file to HTML (writes build/login.html)
node src/cli.js examples/login.ui build/login.html

# or print HTML to stdout
node src/cli.js examples/login.ui
```

Open the emitted `.html` in any browser to see the wireframe.

## The language

Brace-delimited, CSS-like. Each node is a header line plus an optional `{ }` block of children:

```
<type> ["label"] [prop ...] [{ <children> }]
```

- **Props live on the header line**; braces hold **only children**. So `{}` always means "contains", and leaf elements (`text`, `input`, `button`) need no braces.
- A prop is a bare flag (`padded`) or a `key:value` pair (`gap:16`, `size:xl`, `placeholder:"Email"`). Values are numbers, identifiers, or quoted strings.
- A bare quoted string is the node's label.
- `#` starts a line comment. Indentation is cosmetic (structure comes from braces).
- One constraint: a node's header words must be on one line; the opening `{` may
  be on the next line.

### Elements (current)

| Type | Role | Notes |
|---|---|---|
| `screen` | frame | labeled card; holds one layout child |
| `row` / `column` | layout | flexbox; props `gap`, `padded`/`pad`, `align`, `justify`. `row` also takes `fill` — children divide the row evenly instead of shrink-wrapping, for nav/tab bars |
| `box` | layout | dashed-border container |
| `text` | content | prop `size:` (`sm`/`md`/`lg`/`xl`) |
| `button` | control | prop `variant:primary` |
| `input` | control | prop `placeholder:"…"` |
| `image` | content | props `w`, `h` |

This is the v1 vocabulary; more components (checkbox, select, card, heading, …) are planned — see [docs/engineering/architecture.md](docs/engineering/architecture.md).

## How it works

```
.ui source  →  parser  →  AST  →  renderer  →  HTML/CSS
```

- **`src/parser.js`** — tokenizes and parses the brace grammar into an AST (`{ type, label, props, children }`). Syntax only; it knows nothing about which element types or props are valid.
- **`src/renderer.js`** — walks the AST and emits a standalone HTML document. Layout is delegated to the browser: `row`/`column` become flexbox, so there is no layout math in the code.
- **`src/cli.js`** — the entry point wiring the two together.

The AST shape is the stable contract between the halves — it's what let the surface syntax change from indentation-based to brace-based without touching the renderer.

For the full design — the planned validation stage, the component registry as single source of truth, and the decision records behind it — read [docs/engineering/architecture.md](docs/engineering/architecture.md). Note that the validator, registry, and doc generator described there are **planned, not yet implemented**; the code is authoritative for what exists today.

## Layout

```
src/                 parser.js · renderer.js · cli.js
examples/            *.ui sample sources
docs/engineering/    architecture.md · component-scope.md · build-plan.md
docs/references/     source-links.md — links to the reference corpus (the third-party
                     images themselves are not redistributed; see that file)
build/               compiler output (git-ignored)
```