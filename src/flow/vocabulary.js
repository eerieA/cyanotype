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

  // A column of the flow's grid, headed by its label and `id:` when it has
  // either. Its decisions stack in the gap before it.
  stage: {
    role: "flow",
    label: "optional",
    children: ["step", "decision", "terminal"],
    props: {
      id: { type: "string" },
    },
  },

  // A screen in the flow, named by the screen's label. `id:` is drawn as its
  // badge, and `caption:` in place of its name where the two differ. `row:`
  // places it in a row of its column other than the next.
  step: {
    role: "flow",
    label: "required",
    children: ["to", "note"],
    props: {
      id: { type: "string" },
      caption: { type: "string" },
      row: { type: "number" },
    },
  },

  // A branch point, drawn as a diamond with its name, or its caption, inside.
  decision: {
    role: "flow",
    label: "required",
    children: ["to"],
    props: {
      caption: { type: "string" },
      row: { type: "number" },
    },
  },

  // Where the flow leaves the system. Nothing leads out of it.
  terminal: {
    role: "flow",
    label: "required",
    children: false,
    props: {
      caption: { type: "string" },
      row: { type: "number" },
    },
  },

  // One line of prose under its node, in source order.
  note: {
    role: "flow",
    label: "required",
    children: false,
    props: {},
  },

  // An edge out of its parent, to the node its label names. `from:` quotes
  // the label of the control it leaves (ADR-006); without it, the edge leaves
  // the whole node. `label:` is drawn on the edge.
  to: {
    role: "flow",
    label: "required",
    children: false,
    props: {
      from: { type: "string" },
      label: { type: "string" },
    },
  },
};

module.exports = { vocabulary };
