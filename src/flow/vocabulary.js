// Layer 2's node types, in the registry's shape, so validate.js checks a flow's
// structure as it checks a screen's. A flow node draws nothing of its own
// through an entry: the flow page (./page.js) lays the whole flow out, so no
// entry has a `render`.
//
// Every entry's role is "flow", which validate.js reads to refuse x:. Each node
// is named by its label (component-scope.md §4.1), and a copy would repeat it.

const vocabulary = {
  flow: {
    role: "flow",
    label: "optional",
    children: ["stage"],
    props: {},
  },

  // A column of the flow's grid.
  stage: {
    role: "flow",
    label: "none",
    children: ["step"],
    props: {},
  },

  // A screen in the flow, named by the screen's label.
  step: {
    role: "flow",
    label: "required",
    children: ["to"],
    props: {},
  },

  // An edge out of its parent, to the node its label names. `from:` quotes
  // the label of the control it leaves (ADR-006); without it, the edge leaves
  // the whole node.
  to: {
    role: "flow",
    label: "required",
    children: false,
    props: {
      from: { type: "string" },
    },
  },
};

module.exports = { vocabulary };
