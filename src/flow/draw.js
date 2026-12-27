// The flow page's script (ADR-007). It runs in the viewer's browser when the
// page loads, draws each partial screen at its region's width, measures each
// node and each addressed control or region where the browser laid them out, writes those boxes into the page as the anchor table,
// and draws the edges over the screens. page.js inlines it with toString(), so
// it must not refer to anything outside its own body.
//
// The compiler has resolved every name before this runs (flow/validate.js), so
// what is left to fail here is finding the place in the screen's markup, which
// ADR-004 forbids marking for a flow. A region or a field is found by the name
// its own source gives it (`data-name`), and a control by its text: the one element in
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

  // A step's part-of: screen that names a region with into: is drawn as wide as
  // that region. The whole is sized first, since it can be a part itself. A part
  // keeps its own width when it has a frame:, when this flow has no step for the
  // whole, or when into: names a control by its label. The width is scaled from
  // the one measured, because a stop can draw the two screens at different zooms.
  function sizeParts(nodes) {
    const sized = new Set();
    const size = (node) => {
      const whole = nodes.get(node.dataset.partOf);
      if (whole === undefined || sized.has(node)) return;
      sized.add(node);
      size(whole);
      const screen = node.querySelector(":scope > .screen");
      const region = [...whole.querySelectorAll("[data-name]")].find((el) => el.dataset.name === node.dataset.into);
      if (screen === null || region === undefined) return;
      const scale = region.getBoundingClientRect().width / screen.getBoundingClientRect().width;
      screen.style.width = `${parseFloat(getComputedStyle(screen).width) * scale}px`;
    };
    nodes.forEach(size);
  }

  // How far an edge stays off a screen's side, which clears a device's bezel
  // (drawn outside the screen's box) and leaves the arrowhead room.
  const CLEAR = 14;

  // Each end of an edge is a place: { box, node, whole, isNode, region, hemmed }.
  // `box` is what the edge touches (the node's screen or shape, or a control or
  // region in it), `node` the node's screen or shape, and `whole` the node with
  // its caption and notes. An edge touches a control and stops CLEAR of a node. By
  // a region's side it goes CLEAR inside, since a region can reach the screen's
  // edge, where a device's bezel would hide the arrowhead.
  const off = (place) => (place.isNode ? CLEAR : place.region ? -CLEAR : 0);
  const middle = (box) => box.y + box.h / 2;

  // An edge between two nodes of one column drops (or climbs) from the source's
  // bottom to the target's top: straight, unless one end is a region or a
  // control that the other is not over, which takes a turn beside the source.
  function straight(source, target) {
    const down = target.node.y > source.node.y;
    const inset = source.region ? CLEAR : 0;
    const start = { x: source.dropX ?? source.box.x + source.box.w / 2, y: down ? source.box.y + source.box.h - inset : source.box.y + inset };
    const over = target.dropX === undefined && start.x > target.box.x && start.x < target.box.x + target.box.w;
    const x = over || (target.isNode && !source.region) ? start.x : target.dropX ?? target.box.x + target.box.w / 2;
    const y = down ? target.box.y - off(target) : target.box.y + target.box.h + off(target);
    const turnY = down ? source.whole.y + source.whole.h + CLEAR : source.node.y - CLEAR;
    const turn = x === start.x ? "" : `V${turnY}H${x}`;
    return { start, d: `M${start.x} ${start.y}${turn}V${y}`, labelAt: { x, y: (start.y + y) / 2 } };
  }

  // An edge to a later column goes out of the source's right side, across the
  // gap to the target's column, and into the target's left side: level, where
  // the start lies beside the target, and otherwise at the target's middle. Its
  // vertical runs in a lane of the gap (see lanes below). An end on a bottom or
  // top edge (see bottoms and tops below) has its own start or entry instead.
  function forward(source, target) {
    const out = source.bottom ?? source.top ?? { start: { x: source.box.x + source.box.w + off(source), y: middle(source.box) } };
    const y = out.y ?? out.start.y;
    const beside = y > target.box.y && y < target.box.y + target.box.h;
    return { points: [], y, ...out, ...(target.bottom?.entry ?? enterLeft(target, beside ? y : middle(target.box))) };
  }

  const enterLeft = (target, y) => ({ entryY: y, tail: `H${target.box.x - off(target)}` });

  // A control with something beside it on one side (BUS beside RAIL) cannot
  // leave by that side without seeming to leave its neighbour. Hemmed in on the
  // right, a forward edge leaves by the left, goes down beside the source node,
  // and under it to the target, as the corpus draws it; this needs the target
  // below the whole source node, caption and notes included, and otherwise the
  // edge leaves by the right. A region hemmed in uses its bottom edge instead.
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

  // How much of what a screen draws a line from the control's middle would cross
  // on its way out, by the "right" or the "top", as a length. Only elements with
  // nothing inside them count, since a line may cross a container's empty part.
  function crossed(body, control, side) {
    const c = control.getBoundingClientRect();
    const [x, y] = [c.left + c.width / 2, c.top + c.height / 2];
    return [...body.querySelectorAll("*")].reduce((sum, el) => {
      if (el.childElementCount > 0 || control.contains(el)) return sum;
      const r = el.getBoundingClientRect();
      if (side === "right") return r.left >= c.right - 0.5 && r.top < y && r.bottom > y ? sum + r.width : sum;
      return r.bottom <= c.top + 0.5 && r.left < x && r.right > x ? sum + r.height : sum;
    }, 0);
  }

  const AROUND = 40;

  function around(source, target) {
    const start = { x: source.box.x, y: middle(source.box) };
    const { entryY, tail } = target.bottom?.entry ?? enterLeft(target, middle(target.box));
    const x = source.node.x - AROUND;
    return { start, d: `M${start.x} ${start.y}H${x}V${entryY}${tail}`,
      labelAt: { x: (x + target.node.x - CLEAR) / 2, y: entryY } };
  }

  // A control hemmed in on its right whose target is not below its screen, as a
  // sidebar's search button beside a document, leaves by its top and passes over
  // the screen. The edges over one node have a level each, the rightmost control's
  // nearest the node, which keeps one's level from crossing another's climb. The
  // levels stay below what is above the node, a caption or the flow's name.
  const OVER = 8;
  function tops(edges) {
    const byNode = new Map();
    for (const e of edges) byNode.set(e.node, [...(byNode.get(e.node) ?? []), e]);
    for (const group of byNode.values()) {
      group.sort((a, b) => b.source.box.x - a.source.box.x);
      group.forEach(({ source }, i) => {
        const { box, node } = source;
        const y = round(node.y - CLEAR - (OVER * i) / Math.max(1, group.length - 1));
        source.top = { start: { x: round(box.x + box.w / 2), y: box.y }, points: [`V${y}`], y };
      });
    }
  }

  // A region with a neighbour on the side an edge would use, as an editor
  // between a sidebar and a preview has, is left and entered by its bottom
  // edge: straight down, clear of the whole node, then to its lane. The ends on
  // one bottom edge spread along it, and each end under one node has a level of
  // its own. Those that turn right are ordered from the right, the highest other
  // end first and nearest the node, and those that turn left from the left,
  // which keeps one's level from crossing another's drop. An edge within a
  // column drops straight, so it takes a point (`dropX`) but no level. `ends`
  // holds { place, name, turns, otherY }, `name` being the node's and `turns`
  // "left", "right" or "". Gives each place that turns its `bottom`: as a
  // source, a start, the path to its level and that level, and as a target, an
  // entry. Returns how far down each node's levels reach, which stays inside
  // the gap between two nodes however many there are. A region and one inside it
  // can come to the same point, so points under one node are kept APART.
  const LEVELS = 30;
  const APART = 8;
  function bottoms(ends) {
    const groups = (list, keyOf) => {
      const by = new Map();
      for (const e of list) by.set(keyOf(e), [...(by.get(keyOf(e)) ?? []), e]);
      return [...by.values()];
    };
    for (const group of groups(ends, (e) => `${e.name} ${e.place.box.x} ${e.place.box.y}`)) {
      const up = (a, b) => a.otherY - b.otherY;
      const turning = (way) => group.filter((e) => e.turns === way).sort(up);
      const order = [...turning("left"), ...turning(""), ...turning("right").reverse()];
      order.forEach((e, i) => { e.place.dropX = round(e.place.box.x + (e.place.box.w * (i + 1)) / (order.length + 1)); });
    }
    for (const group of groups(ends, (e) => e.name)) {
      group.sort((a, b) => a.place.dropX - b.place.dropX);
      group.forEach(({ place }, i) => {
        if (i > 0 && place.dropX - group[i - 1].place.dropX < 1) place.dropX = group[i - 1].place.dropX + APART;
      });
    }
    const levels = new Map();
    for (const group of groups(ends.filter((e) => e.turns), (e) => e.name)) {
      const order = [...group.filter((e) => e.turns === "right").sort((a, b) => b.place.dropX - a.place.dropX),
        ...group.filter((e) => e.turns === "left").sort((a, b) => a.place.dropX - b.place.dropX)];
      const step = Math.min(CLEAR, LEVELS / order.length);
      order.forEach(({ place }, i) => {
        const x = place.dropX;
        const edge = place.box.y + place.box.h + off(place);
        const y = round(place.whole.y + place.whole.h + step * (i + 1));
        place.bottom = { start: { x, y: edge }, points: [`V${y}`], y, entry: { entryY: y, tail: `H${x}V${edge}` } };
      });
      levels.set(group[0].name, step * order.length);
    }
    return levels;
  }

  // An edge to an earlier column goes out of the source's left side and into
  // the target's right side. Two things can be in its way. A control hemmed in
  // on its left leaves by the right instead and passes under its own node; the
  // columns between, when the target is not in the next one, are passed under
  // too (`under`, below). `points` is the path before the first lane, and `y`
  // the height it comes to that lane at.
  // `levels` is how far under the node its regions' edges have taken levels.
  function backward(source, levels) {
    if (source.bottom) return source.bottom;
    const { box, node, whole } = source;
    const y = middle(box);
    if (!source.hemmed("left") || source.hemmed("right")) return { start: { x: box.x - off(source), y }, points: [], y };
    const below = whole.y + whole.h + levels + CLEAR;
    const right = Math.max(node.x + node.w, whole.x + whole.w) + CLEAR;
    return { start: { x: box.x + box.w, y }, points: [`H${right}`, `V${below}`], y: below };
  }

  // Where each back edge enters its target: level, where it runs beside the
  // target, and otherwise at the middle of a control, or of a decision, which is
  // its point. A step's or region's middle is where its own edges leave, so there
  // the edges from below spread down its lower half and those from above up its
  // upper half, the nearest source nearest the middle, which keeps them from
  // crossing in their lanes.
  function arrivals(edges) {
    const byTarget = new Map();
    for (const e of edges) {
      if (e.target.bottom) { Object.assign(e, e.target.bottom.entry); continue; }
      const { box } = e.target;
      e.entryY = middle(box);
      e.tail = `H${box.x + box.w + off(e.target)}`;
      if (e.arriveFrom > box.y && e.arriveFrom < box.y + box.h) e.entryY = e.arriveFrom;
      else if (e.target.region || (e.target.isNode && e.intoStep)) {
        const key = `${e.to} ${e.target.region} ${e.arriveFrom > e.entryY}`;
        if (!byTarget.has(key)) byTarget.set(key, []);
        byTarget.get(key).push(e);
      }
    }
    for (const group of byTarget.values()) {
      const at = group[0].entryY;
      group.sort((a, b) => Math.abs(a.arriveFrom - at) - Math.abs(b.arriveFrom - at));
      group.forEach((e, i) => {
        const by = (e.target.box.h / 2) * ((i + 1) / (group.length + 1));
        e.entryY = round(at + (e.arriveFrom > at ? by : -by));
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
    e.d = `M${e.start.x} ${e.start.y}${e.points.join("")}`
      + e.crossings.map((c) => `H${c.x}V${c.toY}`).join("") + e.tail;
    e.labelAt = { x: last.x, y: e.entryY };
  }

  // The straight pieces of an edge's path, as [x1, y1, x2, y2].
  function piecesOf(d) {
    let [x, y] = /^M(\S+) ([\d.-]+)/.exec(d).slice(1).map(Number);
    return [...d.matchAll(/([HV])([\d.-]+)/g)].map(([, axis, value]) => {
      const from = [x, y];
      if (axis === "H") x = Number(value); else y = Number(value);
      return [...from, x, y];
    });
  }

  // A label sits just above its edge's last turn (`labelAt`) where that is clear,
  // and otherwise on the clearest place along its own edge, the nearest first.
  // Covering another label is worst, then another edge or what the page draws,
  // then a second piece of its own edge.
  const LABEL_STEP = 8;
  function placeLabels(flow, origin, edges) {
    const meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const boxOf = ([x1, y1, x2, y2]) => ({ x: Math.min(x1, x2) - 1, y: Math.min(y1, y2) - 1, w: Math.abs(x2 - x1) + 2, h: Math.abs(y2 - y1) + 2 });
    const lines = edges.map((e) => piecesOf(e.d).map(boxOf));
    const drawn = [...flow.querySelectorAll(".screen, .flow-shape, .flow-caption-head > *, .flow-part, .flow-notes, .flow-stage, .flow-name")]
      .map((el) => boxIn(origin, el));
    const taken = [];
    edges.forEach((e, i) => {
      if (e.labelEl === undefined) return;
      const { w, h } = boxIn(origin, e.labelEl);
      const boxAt = ({ x, y }) => ({ x: x - w / 2, y: y - h / 2, w, h });
      const count = (boxes, box) => boxes.filter((b) => meets(box, b)).length;
      const others = lines.filter((_, j) => j !== i).flat();
      const first = { x: e.labelAt.x, y: e.labelAt.y - 4 - h / 2, on: -1 };
      const cost = (spot) => {
        const box = boxAt(spot);
        const room = { x: box.x - 6, y: box.y - 3, w: w + 12, h: h + 6 };
        const own = lines[i].filter((_, k) => k !== spot.on);
        return 100 * count(taken, room) + 10 * (count(others, room) + count(drawn, room)) + count(own, box);
      };
      const along = piecesOf(e.d).flatMap(([x1, y1, x2, y2], on) => {
        const n = Math.ceil((Math.abs(x2 - x1) + Math.abs(y2 - y1)) / LABEL_STEP);
        return Array.from({ length: Math.max(0, n - 1) }, (_, k) =>
          ({ x: x1 + ((x2 - x1) * (k + 1)) / n, y: y1 + ((y2 - y1) * (k + 1)) / n, on }));
      });
      const distance = (spot) => Math.abs(spot.x - first.x) + Math.abs(spot.y - first.y);
      const [best] = [first, ...along].map((spot) => ({ spot, cost: cost(spot) }))
        .sort((a, b) => a.cost - b.cost || distance(a.spot) - distance(b.spot));
      taken.push(boxAt(best.spot));
      e.labelEl.style.left = `${best.spot.x}px`;
      e.labelEl.style.top = `${best.spot.y}px`;
    });
  }

  function draw(flow, svg, e) {
    svg.append(svgEl("path", { class: "flow-edge", d: e.d, "marker-end": "url(#flow-arrow)" }));
    if (!e.source.isNode) svg.append(svgEl("circle", { class: "flow-dot", cx: e.start.x, cy: e.start.y, r: 3 }));
    if (e.label !== undefined) {
      const label = document.createElement("div");
      label.className = "flow-edge-label";
      label.textContent = e.label;
      flow.append(label);
      e.labelEl = label;
    }
  }

  // Every flow's parts first: one flow's width can move the flows beside it.
  const nodesOf = (flow) => new Map([...flow.querySelectorAll(".flow-node")].map((n) => [n.dataset.node, n]));
  for (const flow of document.querySelectorAll(".flow")) sizeParts(nodesOf(flow));

  for (const flow of document.querySelectorAll(".flow")) {
    const origin = flow.getBoundingClientRect();
    const svg = flow.querySelector(".flow-edges");
    const edges = JSON.parse(flow.querySelector(".flow-edge-list").textContent);
    const nodes = nodesOf(flow);
    // A step's box is its screen; a decision's or a terminal's is its shape.
    const shapeOf = (name) => nodes.get(name).querySelector(".screen, .flow-shape");
    const colOf = (name) => Number(nodes.get(name).parentElement.dataset.col);
    // How far right, or down with the levels under them, the nodes of the
    // columns `first` to `last` reach.
    let levels = new Map();
    const reach = (first, last, side) => Math.max(...[...nodes].filter(([name]) => colOf(name) >= first && colOf(name) <= last)
      .map(([name, node]) => {
        const b = boxIn(origin, node);
        return side === "right" ? b.x + b.w : b.y + b.h + (levels.get(name) ?? 0);
      }));

    const anchors = [...nodes.keys()].map((node) => ({ node, ...boxIn(origin, shapeOf(node)) }));
    const gaps = new Map(); // the column on a gap's right -> the crossings in it
    const cross = (gap, crossing) => {
      if (!gaps.has(gap)) gaps.set(gap, []);
      gaps.get(gap).push(crossing);
      return crossing;
    };
    // One end of an edge: `end` is "from" or "into", and `name` its node. Null,
    // with the reason in the anchor table, when what it names is not found.
    const placeOf = (edge, end, name) => {
      const node = boxIn(origin, shapeOf(name));
      const whole = boxIn(origin, nodes.get(name));
      const wanted = edge[end];
      if (wanted === undefined) return { box: node, node, whole, isNode: true, region: "", hemmed: () => false };
      const body = shapeOf(name).querySelector(".screen-body");
      const region = [...body.querySelectorAll("[data-name]")].filter((el) => el.dataset.name === wanted);
      const hits = region.length > 0 ? region : elementsReading(body, wanted);
      if (hits.length !== 1) {
        const error = `${hits.length} elements in the screen read "${wanted}"`;
        anchors.push({ node: name, [end]: wanted, error });
        console.error(`flow edge ${end} '${wanted}' in '${name}': ${error}`);
        return null;
      }
      const box = boxIn(origin, hits[0]);
      anchors.push({ node: name, [end]: wanted, ...box });
      // A named field is a control: only what holds other things is a region.
      const isRegion = region.length > 0 && !hits[0].matches(".input");
      return { box, node, whole, isNode: false, region: isRegion ? wanted : "",
        hemmed: (side) => hemmedIn(body, hits[0], side), crossed: (side) => crossed(body, hits[0], side) };
    };

    const placed = [];
    const ends = [];
    for (const edge of edges) {
      const source = placeOf(edge, "from", edge.node);
      const target = placeOf(edge, "into", edge.to);
      if (source === null || target === null) continue;
      const [sourceCol, targetCol] = [colOf(edge.node), colOf(edge.to)];
      placed.push({ ...edge, source, target, sourceCol, targetCol });
      if (sourceCol === targetCol) {
        // The lower node's edge leaves or enters the upper one's bottom edge.
        const upper = target.node.y > source.node.y ? source : target;
        const other = upper === source ? target : source;
        if (upper.region) ends.push({ place: upper, name: upper === source ? edge.node : edge.to, turns: "", otherY: middle(other.box) });
        continue;
      }
      const isForward = targetCol > sourceCol;
      if (source.region && source.hemmed(isForward ? "right" : "left"))
        ends.push({ place: source, name: edge.node, turns: isForward ? "right" : "left", otherY: middle(target.box) });
      if (!target.isNode && target.hemmed(isForward ? "left" : "right"))
        ends.push({ place: target, name: edge.to, turns: isForward ? "left" : "right", otherY: middle(source.box) });
    }
    levels = bottoms(ends);
    const isBelow = ({ source, target }) => middle(target.box) > source.whole.y + source.whole.h;
    tops(placed.filter((e) => e.targetCol > e.sourceCol && !e.source.isNode && !e.source.bottom && e.source.hemmed("right")
      && !isBelow(e) && e.source.crossed("top") < e.source.crossed("right")));

    const back = [];
    for (const e of placed) {
      const { source, target, sourceCol, targetCol } = e;
      if (sourceCol === targetCol) {
        Object.assign(e, straight(source, target));
      } else if (targetCol < sourceCol) {
        Object.assign(e, backward(source, levels.get(e.node) ?? 0));
        e.intoStep = nodes.get(e.to).querySelector(".flow-shape") === null;
        const skips = sourceCol - targetCol > 1;
        if (skips) e.under = reach(targetCol + 1, sourceCol - 1, "down") + CLEAR * (1 + back.filter((b) => b.under).length);
        e.arriveFrom = e.under ?? e.y;
        back.push(e);
      } else if (!source.bottom && source.hemmed("right") && isBelow(e)) {
        Object.assign(e, around(source, target));
      } else {
        // A lane clears the whole source node, whose caption can be wider than
        // its screen (a thumbnail at wire).
        const sourceRight = Math.max(source.node.x + source.node.w, source.whole.x + source.whole.w);
        Object.assign(e, forward(source, target));
        e.crossings = [cross(targetCol, { left: sourceRight + CLEAR, right: target.node.x - CLEAR, fromY: e.y, toY: e.entryY })];
      }
    }
    arrivals(back);
    for (const e of back) {
      const leftOf = (col) => reach(col - 1, col - 1, "right") + CLEAR;
      const room = Math.min(e.source.node.x, e.source.whole.x) - CLEAR;
      e.crossings = [cross(e.sourceCol, { left: leftOf(e.sourceCol), right: room, fromY: e.y, toY: e.under ?? e.entryY })];
      if (e.under === undefined) continue;
      const nextLeft = Math.min(...[...nodes.keys()].filter((n) => colOf(n) === e.targetCol + 1)
        .map((n) => boxIn(origin, nodes.get(n)).x));
      e.crossings.push(cross(e.targetCol + 1,
        { left: leftOf(e.targetCol + 1), right: nextLeft - CLEAR, fromY: e.under, toY: e.entryY }));
    }
    for (const group of gaps.values()) lanes(group);
    for (const e of placed) if (e.crossings) through(e);
    for (const e of placed) draw(flow, svg, e);
    placeLabels(flow, origin, placed);
    flow.querySelector(".flow-anchors").textContent = JSON.stringify(anchors);
  }
}

module.exports = { drawFlows };
