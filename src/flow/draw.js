// The flow page's script (ADR-007). It runs in the viewer's browser when the
// page loads, measures each node and each addressed control where the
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

  // An edge between two nodes of one column drops (or climbs) straight from
  // the source's bottom to the target's top.
  function straight(source, target) {
    const x = source.x + source.w / 2;
    const down = target.y > source.y;
    const start = { x, y: down ? source.y + source.h : source.y };
    const end = { x, y: down ? target.y - CLEAR : target.y + target.h + CLEAR };
    return { start, end, d: `M${start.x} ${start.y}V${end.y}`, labelAt: { x, y: (start.y + end.y) / 2 } };
  }

  // Any other edge goes out of the source's right side, across the gap to the
  // target's column, and into the target's left side: level, where the start
  // lies beside the target, and otherwise at the target's middle. An edge from
  // a control starts on the control; one from the whole node starts clear of
  // it. Its vertical runs in a lane of the gap (see lanes below).
  function elbow(from, fromControl, target) {
    const start = { x: from.x + from.w + (fromControl ? 0 : CLEAR), y: from.y + from.h / 2 };
    const beside = start.y > target.y && start.y < target.y + target.h;
    return { start, end: { x: target.x - CLEAR, y: beside ? start.y : target.y + target.h / 2 } };
  }

  // A control with something beside it on its right (BUS beside RAIL) cannot
  // leave by that side without seeming to leave its neighbour. Its edge leaves
  // by the left, goes down beside the source node, and under it to the target,
  // as the corpus draws it; this needs the target below the whole source node,
  // caption and notes included, and otherwise the edge leaves by the right.
  function hemmedIn(body, control) {
    const c = control.getBoundingClientRect();
    const y = c.top + c.height / 2;
    return [...body.querySelectorAll("*")].some((el) => {
      if (el.contains(control) || control.contains(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.left >= c.right - 0.5 && r.top < y && r.bottom > y;
    });
  }

  const AROUND = 40;

  function around(from, source, target) {
    const start = { x: from.x, y: from.y + from.h / 2 };
    const end = { x: target.x - CLEAR, y: target.y + target.h / 2 };
    const x = source.x - AROUND;
    return { start, end, d: `M${start.x} ${start.y}H${x}V${end.y}H${end.x}`, labelAt: { x: (x + end.x) / 2, y: end.y } };
  }

  // Edges that cross one gap would share its middle and read as one trunk, so
  // each that has to climb or drop gets its own lane, spread evenly across the
  // gap. The longest climbs take the lanes nearest their sources, which keeps
  // a shorter edge's horizontals from crossing a longer edge's vertical.
  function lanes(group) {
    const left = Math.max(...group.map((e) => e.sourceRight)) + CLEAR;
    const right = Math.min(...group.map((e) => e.end.x));
    const climbing = group.filter((e) => e.start.y !== e.end.y)
      .sort((a, b) => Math.abs(b.end.y - b.start.y) - Math.abs(a.end.y - a.start.y));
    const at = (i, n) => round(left + ((i + 1) * (right - left)) / (n + 1));
    for (const e of group) e.laneX = at(0, 1);
    climbing.forEach((e, i) => { e.laneX = at(i, climbing.length); });
    for (const e of group) {
      e.d = `M${e.start.x} ${e.start.y}H${e.laneX}V${e.end.y}H${e.end.x}`;
      e.labelAt = { x: e.laneX, y: e.end.y };
    }
  }

  function draw(flow, svg, e) {
    svg.append(svgEl("path", { class: "flow-edge", d: e.d, "marker-end": "url(#flow-arrow)" }));
    if (e.fromControl) svg.append(svgEl("circle", { class: "flow-dot", cx: e.start.x, cy: e.start.y, r: 3 }));
    if (e.label !== undefined) {
      const label = document.createElement("div");
      label.className = "flow-edge-label";
      label.textContent = e.label;
      label.style.left = `${e.labelAt.x}px`;
      label.style.top = `${e.labelAt.y}px`;
      flow.append(label);
    }
  }

  for (const flow of document.querySelectorAll(".flow")) {
    const origin = flow.getBoundingClientRect();
    const svg = flow.querySelector(".flow-edges");
    const edges = JSON.parse(flow.querySelector(".flow-edge-list").textContent);
    const nodes = new Map([...flow.querySelectorAll(".flow-node")].map((n) => [n.dataset.node, n]));
    // A step's box is its screen; a decision's or a terminal's is its shape.
    const shapeOf = (name) => nodes.get(name).querySelector(".screen, .flow-shape");
    const colOf = (name) => nodes.get(name).parentElement.dataset.col;

    const anchors = [...nodes.keys()].map((node) => ({ node, ...boxIn(origin, shapeOf(node)) }));
    const gaps = new Map();
    const placed = [];
    for (const edge of edges) {
      const source = boxIn(origin, shapeOf(edge.node));
      const target = boxIn(origin, shapeOf(edge.to));
      let from = source;
      let hemmed = false;
      if (edge.from !== undefined) {
        const body = shapeOf(edge.node).querySelector(".screen-body");
        const hits = elementsReading(body, edge.from);
        if (hits.length !== 1) {
          const error = `${hits.length} elements in the screen read "${edge.from}"`;
          anchors.push({ node: edge.node, from: edge.from, error });
          console.error(`flow edge from '${edge.node}': ${error}`);
          continue;
        }
        from = boxIn(origin, hits[0]);
        anchors.push({ node: edge.node, from: edge.from, ...from });
        hemmed = hemmedIn(body, hits[0]);
      }
      const fromControl = from !== source;
      if (colOf(edge.node) === colOf(edge.to)) {
        placed.push({ ...edge, fromControl, ...straight(from, target) });
        continue;
      }
      const whole = boxIn(origin, nodes.get(edge.node));
      if (hemmed && target.y + target.h / 2 > whole.y + whole.h) {
        placed.push({ ...edge, fromControl, ...around(from, source, target) });
        continue;
      }
      // A lane clears the whole source node, whose caption can be wider than
      // its screen (a thumbnail at wire).
      const sourceRight = Math.max(source.x + source.w, whole.x + whole.w);
      const e = { ...edge, fromControl, sourceRight, ...elbow(from, fromControl, target) };
      const gap = colOf(edge.to);
      if (!gaps.has(gap)) gaps.set(gap, []);
      gaps.get(gap).push(e);
      placed.push(e);
    }
    for (const group of gaps.values()) lanes(group);
    for (const e of placed) draw(flow, svg, e);
    flow.querySelector(".flow-anchors").textContent = JSON.stringify(anchors);
  }
}

module.exports = { drawFlows };
