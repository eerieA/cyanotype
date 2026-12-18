# Deferred features

Features considered and left for later, with what each would take. A feature listed
here is not a commitment to build it.

## Playground

- **A code editor in place of the textarea.** CodeMirror 6 would add syntax
  highlighting and a lint gutter fed by the same diagnostics the list below the
  editor shows. The rest of the page does not depend on which editor it uses
  (`architecture.md` §4, The playground).
- **Autocomplete**, generated from the registry, which already holds each type's
  props and documentation (`src/components/registry.js`). The Structure tab already
  describes the type at the caret (`architecture.md` §4, The playground).
- **A node graph of a flow file** in the Structure tab, beside the outline: its steps,
  decisions and terminals joined by their `to`s, which the outline shows only as
  nested rows.
- **The outline as an ARIA tree.** Each row is a button, so a keyboard user tabs
  through every row of a long outline. The tree pattern would make it one Tab stop,
  moved through with the arrow keys, at about twice the outline's code.
- **A draggable divider** between the editor and the tabbed area, which takes a fixed
  45% of the editor column; on a short window the type info and the outline share
  little room.
- **Choosing among nodes on one line by column**, so `row { button "A" }` selects the
  `button` when the caret is on it. Tokens would need to record their column.
