// Layer 2's node types, in the registry's shape, so validate.js checks a flow's
// structure as it checks a screen's. A flow node draws nothing of its own
// through an entry: the flow page (./page.js) lays the whole flow out, so no
// entry has a `render`.
//
// Every entry's role is "flow", which validate.js reads to refuse x:. Each node
// is named by its label (component-scope.md §4.1), and a copy would repeat it.

// The props every node of the flow's grid takes: a step, a decision or a
// terminal.
const CAPTION = {
  type: "string",
  doc: "Text drawn in place of the node's name, where the two must differ: two nodes may draw the same text, "
    + "but no two share a name.",
  unset: "the name",
};
// Names are unique, so two nodes draw the same text only through caption:.
// That is why caption: alone cannot say the likeness is meant, and like: does.
const LIKE = {
  type: "string",
  doc: "The name of another node that draws the same text, to say the two are different nodes "
    + "meant to look alike.",
  unset: "a node drawing an earlier node's text gets a warning asking whether they are one node",
};
const ROW = {
  type: "number",
  doc: "The row of its column the node sits in, counted from 1. Nodes given one row stack in source order.",
  unset: "the row after the column's previous node",
};

const vocabulary = {
  flow: {
    role: "flow",
    doc: "A screen-flow diagram: how the file's screens lead to one another. "
      + "Its `stage`s are its columns, drawn left to right.",
    label: "optional",
    labelDoc: "The flow's title. Unwritten, no title.",
    children: ["stage"],
    props: {},
  },

  stage: {
    role: "flow",
    doc: "One column of the flow: its steps and terminals stack down it, and its decisions in the gap before it.",
    label: "optional",
    labelDoc: "The column's heading. Unwritten, with no `id:` either, the column has no heading.",
    children: ["step", "decision", "terminal"],
    props: {
      id: { type: "string", doc: "A number or code drawn before the heading.", unset: "no id" },
    },
  },

  step: {
    role: "flow",
    doc: "A screen in the flow, drawn as the screen itself with its caption and notes beneath it.",
    label: "required",
    labelDoc: "The label of the screen it shows, which is also the step's name for a `to`.",
    children: ["to", "note"],
    props: {
      id: { type: "string", doc: "A badge drawn before the caption, such as 1A.", unset: "no badge" },
      caption: CAPTION,
      like: LIKE,
      "part-of": {
        type: "string",
        doc: "The name of the screen this one is only a part of, such as a panel that opens in it or a sidebar in "
          + "another state. Everything else in that screen stays as it is, so it is not written again. "
          + "Drawn under the caption; `into:` can say where in the screen the part goes.",
        unset: "a whole screen",
      },
      into: {
        type: "string",
        doc: "Where in the `part-of:` screen this part goes: a region's `name:`, or an element's label. "
          + "A screen with no `frame:` is drawn as wide as the region. Only with `part-of:`.",
        unset: "the place is not said",
      },
      row: ROW,
    },
    example: `
      screen "Editor" frame:tablet {
          column name:note gap:8 {
              heading "Trip notes"
              text "Pack the tent, the stove and both maps."
          }
          button "Find"
      }

      screen "Find panel" {
          row gap:8 {
              input placeholder:"Find"
              button "Close"
          }
      }

      flow {
          stage {
              step "Editor" {
                  to "Find panel" from:"Find"
              }
          }
          stage {
              step "Find panel" part-of:"Editor" into:note {
                  to "Editor" from:"Close" into:note
              }
          }
      }`,
  },

  decision: {
    role: "flow",
    doc: "A branch point, drawn as a diamond with its name inside. Its `to`s are the options.",
    label: "required",
    labelDoc: "Its name, which a `to` leads to it by.",
    children: ["to"],
    props: {
      caption: CAPTION,
      like: LIKE,
      row: ROW,
    },
  },

  terminal: {
    role: "flow",
    doc: "Where the flow leaves the system, such as to an outside site. Nothing leads out of it.",
    label: "required",
    labelDoc: "Its name, which a `to` leads to it by.",
    children: false,
    props: {
      caption: CAPTION,
      like: LIKE,
      row: ROW,
    },
  },

  note: {
    role: "flow",
    doc: "One line of prose under its step, in source order: the reasoning the diagram carries.",
    label: "required",
    labelDoc: "The line.",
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
      // ADR-006: a control is named by its label, a region by its name:.
      from: {
        type: "string",
        doc: "What the edge leaves: a control, by its label exactly as the screen writes it, or a region, by its `name:`. "
          + "Only on an edge out of a step.",
        unset: "the edge leaves the whole node",
      },
      into: {
        type: "string",
        doc: "What the edge ends at in the target's screen, found as `from:` finds what it leaves. "
          + "Only on an edge to a step.",
        unset: "the edge ends at the whole node",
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
