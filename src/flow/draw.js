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

  // An edge to a later column goes out of the source's right side, across the gap to the
  // target's column, and into the target's left side: level, where the start
  // lies beside the target, and otherwise at the target's middle. An edge from
  // a control starts on the control; one from the whole node starts clear of
  // it. Its vertical runs in a lane of the gap (see lanes below).
  function elbow(from, fromControl, target) {
    const start = { x: from.x + from.w + (fromControl ? 0 : CLEAR), y: from.y + from.h / 2 };
    const beside = start.y > target.y && start.y < target.y + target.h;
    return { start, end: { x: target.x - CLEAR, y: beside ? start.y : target.y + target.h / 2 } };
  }

  // A control with something beside it on one side (BUS beside RAIL) cannot
  // leave by that side without seeming to leave its neighbour. Hemmed in on the
  // right, a forward edge leaves by the left, goes down beside the source node, and under it to the target,
  // as the corpus draws it; this needs the target below the whole source node,
  // caption and notes included, and otherwise the edge leaves by the right.
  function hemmedIn(body, control, side) {
    const c = control.getBoundingClientRect();
    const y = c.top + c.height / 2;
    return [...body.querySelectorAll("*")].some((el) => {
      if (el.contains(control) || control.contains(el)) return false;
      const r = el.getBoundingClientRect();
      const beyond = side === "right" ? r.left >= c.right - 0.5 : r.right <= c.left + 0.5;
      return r.width > 0 && beyond && r.top < y && r.bottom > y;
    });
  }

  const AROUND = 40;

  function around(from, source, target) {
    const start = { x: from.x, y: from.y + from.h / 2 };
    const end = { x: target.x - CLEAR, y: target.y + target.h / 2 };
    const x = source.x - AROUND;
    return { start, end, d: `M${start.x} ${start.y}H${x}V${end.y}H${end.x}`, labelAt: { x: (x + end.x) / 2, y: end.y } };
  }

  // An edge to an earlier column goes out of the source's left side and into
  // the target's right side. Two things can be in its way. A control hemmed in
  // on its left leaves by the right instead and passes under its own node; the
  // columns between, when the target is not in the next one, are passed under
  // too (`under`, below). `points` is the path before the first lane, and `y`
  // the height it comes to that lane at.
  function backward(from, fromControl, source, whole, leaveRight) {
    const y = from.y + from.h / 2;
    if (!leaveRight) return { start: { x: fromControl ? from.x : from.x - CLEAR, y }, points: [], y };
    const below = whole.y + whole.h + CLEAR;
    const right = Math.max(source.x + source.w, whole.x + whole.w) + CLEAR;
    return { start: { x: from.x + from.w, y }, points: [`H${right}`, `V${below}`], y: below };
  }

  // Where each back edge enters its target: level, where it runs beside the
  // target, and otherwise at the middle of a decision, which is its point. A
  // step's middle is where its own edges leave, so there the edges from below
  // spread down its lower half and those from above up its upper half, the
  // nearest source nearest the middle, which keeps them from crossing in their
  // lanes.
  function arrivals(edges) {
    const byTarget = new Map();
    for (const e of edges) {
      const { y, h } = e.target;
      const middle = y + h / 2;
      e.end = { x: e.target.x + e.target.w + CLEAR, y: middle };
      if (e.arriveFrom > y && e.arriveFrom < y + h) e.end.y = e.arriveFrom;
      else if (e.intoStep) {
        const key = `${e.to} ${e.arriveFrom > middle}`;
        if (!byTarget.has(key)) byTarget.set(key, []);
        byTarget.get(key).push(e);
      }
    }
    for (const group of byTarget.values()) {
      const middle = group[0].end.y;
      group.sort((a, b) => Math.abs(a.arriveFrom - middle) - Math.abs(b.arriveFrom - middle));
      group.forEach((e, i) => {
        const off = (e.target.h / 2) * ((i + 1) / (group.length + 1));
        e.end.y = round(middle + (e.arriveFrom > middle ? off : -off));
      });
    }
  }

  // Edges that cross one gap would share its middle and read as one trunk, so
  // each that has to climb or drop gets its own lane, spread evenly across the
  // gap. The longest climbs take the lanes nearest the gap's left, whichever way
  // they run, which keeps a shorter edge's horizontals from crossing a longer
  // edge's vertical. A crossing is { left, right, fromY, toY }: the room its
  // lane has, and where along it the edge comes in and goes out.
  function lanes(group) {
    const left = Math.max(...group.map((c) => c.left));
    const right = Math.min(...group.map((c) => c.right));
    const climbing = group.filter((c) => c.fromY !== c.toY)
      .sort((a, b) => Math.abs(b.toY - b.fromY) - Math.abs(a.toY - a.fromY));
    const at = (i, n) => round(left + ((i + 1) * (right - left)) / (n + 1));
    for (const c of group) c.x = at(0, 1);
    climbing.forEach((c, i) => { c.x = at(i, climbing.length); });
  }

  // An edge's path through the lanes it was given.
  function through(e) {
    const last = e.crossings[e.crossings.length - 1];
    e.d = `M${e.start.x} ${e.start.y}${(e.points ?? []).join("")}`
      + e.crossings.map((c) => `H${c.x}V${c.toY}`).join("") + `H${e.end.x}`;
    e.labelAt = { x: last.x, y: e.end.y };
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
    const colOf = (name) => Number(nodes.get(name).parentElement.dataset.col);
    // How far right, or down, the nodes of the columns `first` to `last` reach.
    const reach = (first, last, side) => Math.max(...[...nodes].filter(([name]) => colOf(name) >= first && colOf(name) <= last)
      .map(([, node]) => { const b = boxIn(origin, node); return side === "right" ? b.x + b.w : b.y + b.h; }));

    const anchors = [...nodes.keys()].map((node) => ({ node, ...boxIn(origin, shapeOf(node)) }));
    const gaps = new Map(); // the column on a gap's right -> the crossings in it
    const cross = (gap, crossing) => {
      if (!gaps.has(gap)) gaps.set(gap, []);
      gaps.get(gap).push(crossing);
      return crossing;
    };
    const placed = [];
    const back = [];
    for (const edge of edges) {
      const source = boxIn(origin, shapeOf(edge.node));
      const target = boxIn(origin, shapeOf(edge.to));
      let from = source;
      let hemmed = () => false;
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
        hemmed = (side) => hemmedIn(body, hits[0], side);
      }
      const fromControl = from !== source;
      const [sourceCol, targetCol] = [colOf(edge.node), colOf(edge.to)];
      if (sourceCol === targetCol) {
        placed.push({ ...edge, fromControl, ...straight(from, target) });
        continue;
      }
      const whole = boxIn(origin, nodes.get(edge.node));
      if (targetCol < sourceCol) {
        const e = { ...edge, fromControl, target, sourceCol, targetCol,
          ...backward(from, fromControl, source, whole, hemmed("left") && !hemmed("right")),
          room: Math.min(source.x, whole.x) - CLEAR,
          intoStep: nodes.get(edge.to).querySelector(".flow-shape") === null };
        const skips = sourceCol - targetCol > 1;
        if (skips) e.under = reach(targetCol + 1, sourceCol - 1, "down") + CLEAR * (1 + back.filter((b) => b.under).length);
        e.arriveFrom = e.under ?? e.y;
        back.push(e);
        placed.push(e);
        continue;
      }
      if (hemmed("right") && target.y + target.h / 2 > whole.y + whole.h) {
        placed.push({ ...edge, fromControl, ...around(from, source, target) });
        continue;
      }
      // A lane clears the whole source node, whose caption can be wider than
      // its screen (a thumbnail at wire).
      const sourceRight = Math.max(source.x + source.w, whole.x + whole.w);
      const e = { ...edge, fromControl, ...elbow(from, fromControl, target) };
      e.crossings = [cross(targetCol, { left: sourceRight + CLEAR, right: e.end.x, fromY: e.start.y, toY: e.end.y })];
      placed.push(e);
    }
    arrivals(back);
    for (const e of back) {
      const leftOf = (col) => reach(col - 1, col - 1, "right") + CLEAR;
      const out = { left: leftOf(e.sourceCol), right: e.room, fromY: e.y, toY: e.under ?? e.end.y };
      e.crossings = [cross(e.sourceCol, out)];
      if (e.under === undefined) continue;
      const nextLeft = Math.min(...[...nodes.keys()].filter((n) => colOf(n) === e.targetCol + 1)
        .map((n) => boxIn(origin, nodes.get(n)).x));
      e.crossings.push(cross(e.targetCol + 1,
        { left: leftOf(e.targetCol + 1), right: nextLeft - CLEAR, fromY: e.under, toY: e.end.y }));
    }
    for (const group of gaps.values()) lanes(group);
    for (const e of placed) if (e.crossings) through(e);
    for (const e of placed) draw(flow, svg, e);
    flow.querySelector(".flow-anchors").textContent = JSON.stringify(anchors);
  }
}

module.exports = { drawFlows };
