# Tree plan

Dec 25, 2026

## Goal

A screen can show a tree, such as the folders of a file sidebar. Lichra's sidebar, written today, is 13 `listitem`s in a flat list, so nothing says that "abc" is in "September", which is in "Records". Nested `accordion`s would hold the structure, but they mean a collapsible section and draw as bordered boxes.

```
tree {
    treeitem "Records" open {
        treeitem "September" open {
            treeitem "abc"
        }
        treeitem "October" closed
    }
    treeitem "README"
    treeitem "Cost control" active
}
```

## Sightings

Two independent references, which `component-scope.md` §3.4 asks for, both in `docs/references/`. Lichra is the case that raised the question, and the rule is met without it.

| | `adobe-photoshop.jpg`, Layers panel | `blender-4.4.jpg`, Outliner |
| --- | --- | --- |
| Nesting | "16" holds "accessories", which holds "bag", which holds layers | "Scene Collection" holds "Collection", which holds "Camera", which holds its data |
| Open and closed | both: "accessories" is open; "cat", "hair" and "belt" are closed, so their contents are not shown | open only |
| Current item | "horns", on a filled row | "Collection", by a brighter label only |
| Icon by the label | a folder, or the layer's thumbnail | one per kind of object: camera, light |
| Row controls | an eye, before the arrow | a checkbox, an eye and a camera, at the row's end |

## Design decisions

**Two types.** `tree` takes only `treeitem`s. `treeitem` needs a label and takes only `treeitem`s, to any depth. The name is `tree`, not `foldertree`, since outlines and settings panels have the same shape.

**State flags, as elsewhere.** `open` draws an item's children, as on `accordion`. `active` marks the current item.

**A leaf has no arrow; a folder does.** An item with children has one, pointing down when `open`. A closed folder whose contents are not written needs a mark of its own, or it would look like a leaf: `closed`, a new state flag. Photoshop's "cat", "hair" and "belt" are that case.

**An item takes `icon:`,** as `tab` and `listitem` do. Both references draw one, and in Blender it tells an item's kind apart.

**Row controls are left out at first.** Both references draw them, so they have earned a place, and they can carry content: Photoshop's layer "15" is hidden, which only its empty eye box shows. But they are the same on nearly every row, so written per item they would cost more than the tree itself. How to write them once for the whole tree, and only the exceptions per item, is its own design. Record it in `component-scope.md` as deferred.

**Gotchas.**

- Labels repeat in real trees: Photoshop's folder "bag" holds a layer "bag", and Blender's "Camera" holds a "Camera". An edge `from:` such a label is an error, as for any repeated label.
- An item's label needs an element of its own in the markup. The flow script matches an element's whole text, and an open item's text includes its children's.
- An item inside a closed one is not drawn, but the validator still accepts it as a `from:`, so the edge would be lost when the page loads. A closed `accordion` has this gap today. Fix it once for both, in `sourceProblem`.

## Settled answers

| Question | Answer |
| --- | --- |
| `closed` as a new flag? | Yes. The alternative, an `icon:folder` on the item, says it is a folder but not that it can be expanded. |
| `selected` or `active` for the current item? | `active`: a tree has one current item across all its levels, while `selected` means chosen among siblings. `sidebar` tabs already take `active`. |

## Steps

Each step is its own commit, asked for before it is made.

1. **The types** in `src/components/registry.js`, `closed` in `STATE_FLAGS`, and their styles at each stop in `src/components/theme.css.js`.
   - Verify: screenshots of Lichra's sidebar at every stop.
2. **Edges from hidden items** are an error in `src/flow/validate.js`.
   - Verify: a smoke test each for a closed `accordion` and a closed `treeitem`, and one for an edge from an open item that has children.
3. **Docs and an example.** `component-scope.md` §3.4 and §3.6 with both sightings, and a tree in `examples/find-in-note.ui`'s sidebar. Regenerate the reference.
   - Verify: `npm test` passes; no em or en dashes in the changed prose.

## Progress

- [x] 1\. The types
- [x] 2\. Edges from hidden items
- [ ] 3\. Docs and an example
