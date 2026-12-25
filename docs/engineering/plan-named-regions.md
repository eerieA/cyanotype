# Named regions plan

Dec 25, 2026

## Goal

An edge can leave, or end at, a region of a screen that has no label of its own, such as the edit area of a note app. Today `from:` finds an element by its label and a container has none, and a `to` ends only at a whole node.

The case is Lichra, a desktop note app drawn in Figma. Pressing ctrl+F in its edit area opens a find panel, and closing the panel returns to the edit area. Backspace in its search results returns to the sidebar. Written today, all three arrows attach to the whole main window, and the edit area is mentioned only in a `note`. ADR-006 keeps a `name:` prop in reserve for the first real case of an unlabelled source, and this is that case.

```
screen "Main window" frame:desktop {
    columns {
        column name:sidebar span:1 { ... }
        column name:editor span:2 { ... }
        column span:2 { ... }
    }
}

step "Main window" {
    to "Press ctrl+F to open Find Panel" from:editor
}
decision "Click close button or press Esc to close Find Panel" {
    to "Main window" into:editor
}
step "Find panel" part-of:"Main window" into:editor
```

## Design decisions

**`name:` goes on containers.** The eight types that take the stacking props, plus `sidebar` and `navbar`, which are regions too. Not on leaves, which have labels. A screen without `name:` renders exactly as now.

**A name is unique in its screen.** A repeated name is an error, and so is a name in an `x:` copy, for ADR-006's reason: N elements from one source line.

**`from:` takes a label or a name.** The parser drops quotes, so `from:editor` and `from:"editor"` are the same, and the validator cannot tell which was meant. It looks among both, and more than one match is an error, as now.

**`into:` on a `to`** is looked up by the same rule in the target screen. A decision or terminal has no regions, so `into:` on an edge to one is an error.

**`into:` on a `step`** says where in the `part-of:` screen the part goes. Without `part-of:` it is an error.

**The markup carries the name.** The page's script finds a control by its text, which a region does not have, so a named container is given a `data-name` attribute. ADR-004 still holds: the attribute comes from the screen's own source, whether or not a flow uses it.

**An edge to or from a region uses its bottom edge.** The edit area sits between two columns, so an edge through its side would cross a neighbour. It runs straight down from the region, clear of the whole node, then to its lane. A region with nothing beside it on the side facing the other node uses that side instead.

- Several edges on one bottom edge spread along it, as `arrivals` spreads edges down a step's side.
- A step's caption and notes sit under its screen, so the line down can cross them. Check this in the drawing before settling the route.
- Anything in the screen below the region is crossed. Lichra has nothing there.

**The cost, for ADR-006 to record.** A screen now holds a name that is there mainly for flows to use, and a name on the wrong container is a mistake only the drawing shows.

**Not in scope.** Forward edges from a control hemmed in by its neighbours, such as Lichra's search button, still cross what is beside them.

## Settled answers

| Question | Answer |
| --- | --- |
| Is a step's `into:` drawn? | Yes, in the caption: "Part of Main window, in editor". Otherwise a reader of the page still needs a `note` repeating it. It is the one place a name is drawn. |
| Which example shows it? | `examples/find-in-note.ui`, extended. Examples stay generic, so that a reader can tie them to apps they know, so Lichra itself is not one. |

## Steps

Each step is its own commit, asked for before it is made.

1. **`name:` in Layer 1**, in `src/components/registry.js`: the prop, and `data-name` in the markup.
   - Verify: `examples/login.body.html` still matches; a named container renders with the attribute.
2. **Name resolution** in `src/flow/validate.js` and `src/flow/vocabulary.js`: names in `from:`, `into:` on `to` and `step`, uniqueness. `sourceProblem` becomes the lookup for both ends.
   - Verify: a smoke test for each error, with its line: an unknown name, a repeated name, a name in an `x:` copy, a name equal to a label, `into:` on an edge to a decision, `into:` on a step without `part-of:`.
3. **Drawing** in `src/flow/page.js` and `src/flow/draw.js`: `into` in the edge list, regions in the anchor table, bottom-edge routes in both directions, and the caption. `examples/find-in-note.ui` names its regions, with its find panel opened from the note's region by a decision rather than from a button.
   - Verify: existing flows' edge paths are unchanged; a smoke test holds a region's edges to its box and out of its neighbours', at every stop; a screenshot of Lichra against its SVG.
4. **Docs.** Amend ADR-006: the prop is adopted, with Lichra as the case. Update `component-scope.md` §4 and §4.1, whose `part-of:` paragraph says containers have no names, and the comments in `draw.js` and `validate.js` that say a control is found only by its text. Regenerate the reference.
   - Verify: `node src/docs-gen.js --check` passes; no em or en dashes in the changed prose.

## Progress

- [x] 1\. `name:` in Layer 1
- [x] 2\. Name resolution
- [x] 3\. Drawing
- [ ] 4\. Docs
