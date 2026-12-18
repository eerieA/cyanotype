# Plan: the playground's Structure panel

A working plan, deleted once the last step is done; by then `architecture.md`
(The playground) describes the panel and `deferred-features.md` holds what was left
for later.

## Goal

Help someone new to the DSL learn it from the examples. With the caret on a node in
the editor, the playground shows what that node's type is and can take, and where the
node sits in the document's tree. The tree also gives an overview of a block too long
to read by its indentation.

## Decisions

- **Driven by the caret, not by hover.** `selectionStart` on `click` and `keyup` works
  in the textarea, needs no code editor, and also follows a caret moved by keyboard.
  Hover would leave out keyboard and touch users. This panel replaces the "hover docs"
  half of the deferred "Autocomplete and hover docs" item.
- **Type info comes from the word under the caret; the tree comes from the latest
  successful parse.** Half-typed source is the normal state while editing. The type
  word can be looked up even when the source does not parse. The tree is redrawn
  whenever the source parses, even if it then fails validation, so it is often fresher
  than the preview. A tree from an older parse is dimmed, like a stale preview.
- **No manual "render" button.** It would not help the panel: the tree would only be
  as fresh as the last click, which is usually older than the last parse. Overleaf
  needs one because a LaTeX compile takes seconds; a compile here takes milliseconds,
  and the preview already keeps the last good render.
- **The caret's node is the innermost block the caret's line falls in.** Each node
  records the line of its closing `}` as `end` (`src/parser.js`), so a caret on a
  blank line or a `}` inside a long block still finds that block. A line outside
  every node, such as a comment above the first root, selects nothing.
- **Several nodes on one line: the outermost wins.** Tokens record a line but no
  column (`src/parser.js`), so the caret selects the first node that starts on its
  line. Picking by column would need columns in the tokenizer.
- **Both vocabularies, looked up by name.** A flow file holds its screens as well as
  its flows (`src/flow/validate.js`), so the vocabulary cannot be chosen per file.
  No type name is in both, so a type word is looked up in `src/components/registry.js`
  and then `src/flow/vocabulary.js`, which also works while the source does not parse.
- **The type info words a type as the reference does.** The synopsis and each prop's
  name, values and unwritten behaviour come from `src/schema-text.js`, which docs-gen
  also prints from, so the panel and `docs/dsl-reference.md` cannot drift apart.
- **The type info and the outline scroll apart,** the type info above, foldable, so
  following the caret through the outline never scrolls the type info away. The tabbed
  area takes 45% of the editor column to give both room.
- **The panel shares a tabbed area with the diagnostics:** "Problems" and
  "Structure". Structure is the tab that opens first, since the panel is for someone
  learning the DSL. The Problems tab counts the diagnostics, in red when any is an
  error, so errors are not missed while Structure is open.

## Steps

1. `playground/compile.js` also returns the AST of a source that parses, and the
   bundle (`scripts/build-playground.mjs`, `globalThis.cyanotype`) exposes the
   registry and the flow vocabulary.
   Verify: `npm test` passes.
2. Tabs on the diagnostics area: "Problems" (with the error count) and "Structure".
   Verify: diagnostics still list and jump to their line as before.
3. Structure tab, tree: an outline of the latest successful parse, one row per node,
   collapsible. Clicking a row jumps to its line. The node at the caret is
   highlighted and its parents expanded; the path down to it is the breadcrumb.
   Verify: in the playground, on the longest examples and on a flow file, the
   highlight follows the caret, and a broken source leaves the last tree, dimmed.
4. Structure tab, type info: for the type word under the caret, its `doc`, its props
   (type, enum values, `default:` or `unset:`), its state flags, the props it takes
   from its parent (`childProps`), and the child types it allows.
   Verify: the panel for `screen`; a child of `screen` (shows `anchor:`); a child of
   `columns` (shows `span:`); a flow-file type; a type word on a line that does not
   parse.
5. Docs: describe the panel in `architecture.md` (The playground), and add
   `src/schema-text.js` to its source tree. In
   `deferred-features.md`, reduce "Autocomplete and hover docs" to autocomplete, and
   add a node-graph view of a flow file in the Structure tab.
   Verify: `node src/docs-gen.js --check` and `npm test` pass.

## Progress

- [x] 1. AST and vocabularies exposed
- [x] 2. Tabs
- [x] 3. Tree
- [x] 4. Type info
- [ ] 5. Docs
