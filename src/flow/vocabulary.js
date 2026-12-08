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

  to: {
    role: "flow",
    doc: "An edge out of the node it is written in.",
    label: "required",
    labelDoc: "The name of the node the edge leads to: a step's screen label, or a decision's or terminal's label.",
    children: false,
    props: {
      // ADR-006: an edge names its source control by quoting its label.
      from: {
        type: "string",
        doc: "The label of the control the edge leaves, quoted exactly as the screen writes it. "
          + "Only on an edge out of a step.",
        unset: "the edge leaves the whole node",
      },
      label: {
        type: "string",
        doc: "Text drawn on the edge, such as the gesture that follows it (\"Swipe up\").",
        unset: "no text",
      },
    },
    example: `
      screen "Inbox" {
          button "Write back"
      }

      screen "Compose" {
          text "Your reply"
      }

      flow "Reply" {
          stage {
              step "Inbox" {
                  to "Compose" from:"Write back" label:"Tap"
              }
          }
          stage {
              step "Compose"
          }
      }`,
  },
};

module.exports = { vocabulary };
