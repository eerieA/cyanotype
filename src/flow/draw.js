// The flow page's script (ADR-007). It runs in the viewer's browser when the
// page loads, measures each node's screen and each addressed control where the
// browser laid them out, writes those boxes into the page as the anchor table,
// and draws the edges over the screens. page.js inlines it with toString(), so
// it must not refer to anything outside its own body.
//
// The compiler has resolved every name before this runs (flow/validate.js), so
// what is left to fail here is finding the control in the screen's markup,
// which ADR-004 forbids marking. It is found by its text: the one element in
// the screen's body whose whole text is the quoted label, the deepest where a
// wrapper's text is the same. The compiler has checked that exactly one
// element in the source carries that label, but a screen can also draw text
// from a prop (a placeholder, the status bar's time), which the compiler does
// not see; if that makes a second match, the edge is not drawn and its row in
// the anchor table says why.

function drawFlows() {
  const SVG = "http://www.w3.org/2000/svg";
  const round = (n) => Math.round(n * 100) / 100;

  // A box relative to the flow's own box, which the edge layer covers.
  function boxIn(origin, el) {
    const r = el.getBoundingClientRect();
    return { x: round(r.left - origin.left), y: round(r.top - origin.top), w: round(r.width), h: round(r.height) };
  }

  function elementsReading(root, label) {
    const hits = [];
    const visit = (el) => {
      let deeper = false;
      for (const child of el.children) if (visit(child)) deeper = true;
      if (deeper) return true;
      if (el.textContent.trim() !== label) return false;
      hits.push(el);
      return true;
    };
    visit(root);
    return hits;
  }

  function svgEl(name, attrs) {
    const el = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  }

  // How far an edge stays off a screen's side, which clears a device's bezel
  // (drawn outside the screen's box) and leaves the arrowhead room.
  const CLEAR = 14;

  // Out of the source's right side, across the gap between the two screens,
  // and into the target's left side: level, where the start lies beside the
  // target, and otherwise at the target's middle. An edge from a control
  // starts on the control, at a dot; one from the whole screen starts clear of
  // it. Its label sits over the segment that enters the target, centred on the
  // gap between the screens.
  function drawEdge(flow, svg, edge, from, sourceScreen, target) {
    const fromControl = from !== sourceScreen;
    const start = { x: from.x + from.w + (fromControl ? 0 : CLEAR), y: from.y + from.h / 2 };
    const beside = start.y > target.y && start.y < target.y + target.h;
    const end = { x: target.x - CLEAR, y: beside ? start.y : target.y + target.h / 2 };
    const midX = (sourceScreen.x + sourceScreen.w + target.x) / 2;
    svg.append(svgEl("path", {
      class: "flow-edge", d: `M${start.x} ${start.y}H${midX}V${end.y}H${end.x}`,
      "marker-end": "url(#flow-arrow)",
    }));
    if (fromControl) svg.append(svgEl("circle", { class: "flow-dot", cx: start.x, cy: start.y, r: 3 }));
    if (edge.label !== undefined) {
      const label = document.createElement("div");
      label.className = "flow-edge-label";
      label.textContent = edge.label;
      label.style.left = `${midX}px`;
      label.style.top = `${end.y}px`;
      flow.append(label);
    }
  }

  for (const flow of document.querySelectorAll(".flow")) {
    const origin = flow.getBoundingClientRect();
    const svg = flow.querySelector(".flow-edges");
    const edges = JSON.parse(flow.querySelector(".flow-edge-list").textContent);
    const nodes = new Map([...flow.querySelectorAll(".flow-node")].map((n) => [n.dataset.node, n]));
    const screenOf = (name) => nodes.get(name).querySelector(".screen");

    const anchors = [...nodes.keys()].map((node) => ({ node, ...boxIn(origin, screenOf(node)) }));
    for (const edge of edges) {
      const sourceScreen = boxIn(origin, screenOf(edge.node));
      let from = sourceScreen;
      if (edge.from !== undefined) {
        const hits = elementsReading(screenOf(edge.node).querySelector(".screen-body"), edge.from);
        if (hits.length !== 1) {
          const error = `${hits.length} elements in the screen read "${edge.from}"`;
          anchors.push({ node: edge.node, from: edge.from, error });
          console.error(`flow edge from '${edge.node}': ${error}`);
          continue;
        }
        from = boxIn(origin, hits[0]);
        anchors.push({ node: edge.node, from: edge.from, ...from });
      }
      drawEdge(flow, svg, edge, from, sourceScreen, boxIn(origin, screenOf(edge.to)));
    }
    flow.querySelector(".flow-anchors").textContent = JSON.stringify(anchors);
  }
}

module.exports = { drawFlows };
