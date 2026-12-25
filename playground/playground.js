// The playground page: the editor with its line gutter, the toolbar, the
// diagnostics list, and the preview. cyanotype.js, loaded first, defines globalThis.cyanotype
// (scripts/build-playground.mjs).

const {
  compile, examples, registry, STATE_FLAGS, vocabulary, synopsis, propName, valueText, unwrittenText, flowGraph, placeNodes, rootsOf, viewNames,
} = globalThis.cyanotype;
const source = document.getElementById("source");
const gutter = document.querySelector(".gutter");
const preview = document.getElementById("preview");
const problems = document.getElementById("diagnostics");
const noProblems = document.getElementById("no-problems");
const problemCount = document.getElementById("problem-count");
const tabs = [...document.querySelectorAll('[role="tab"]')];
const picker = document.getElementById("examples");
const viewMenu = document.getElementById("view");
const notice = document.getElementById("notice");
const downloadButton = document.getElementById("download");
const radios = [...document.querySelectorAll('input[name="fidelity"]')];

const INDENT = "    "; // the indent the examples use
const DELAY = 300; // ms after the last keystroke before the preview recompiles
const SAVE_KEY = "cyanotype-playground-source";
const DEFAULT_EXAMPLE = "login.ui";
const LABEL_MAX = 16;
if (!(DEFAULT_EXAMPLE in examples)) throw new Error(`no example named "${DEFAULT_EXAMPLE}" in examples/`);

let fidelity = document.querySelector('input[name="fidelity"]:checked').value;
let view = null; // the one screen or flow shown (src/view.js), or null for the whole file
let names = { flow: [], screen: [] }; // what the Show menu lists, from the latest source that parsed
let timer;

// A source with errors leaves the last good render in place, dimmed, so the
// preview does not blank out on every half-typed line. Replacing srcdoc
// reloads the frame, so its scroll position is carried over by hand.
function renderPreview() {
  let result = compile(source.value, fidelity, view);
  if (result.ast && updateViews(result.ast)) result = compile(source.value, fidelity, view);
  const { html, diagnostics, ast } = result;
  showDiagnostics(diagnostics);
  showStructure(ast);
  preview.classList.toggle("stale", html === null);
  downloadButton.disabled = html === null;
  if (html === null || html === preview.srcdoc) return;
  const { scrollX, scrollY } = preview.contentWindow;
  preview.addEventListener("load", () => preview.contentWindow.scrollTo(scrollX, scrollY), { once: true });
  preview.srcdoc = html;
}

// Lists the source's flows and screens in the Show menu, and keeps the view on
// one it has. A name being edited is followed, so typing in the shown screen's
// label does not lose it: the list is the same but for that name. When the
// shown one is gone, the whole file is shown. Returns whether the view changed.
function updateViews(ast) {
  const before = names;
  names = viewNames(ast);
  const shown = view;
  if (view && !names[view.type].includes(view.name)) {
    const [was, now] = [before[view.type], names[view.type]];
    const at = was.indexOf(view.name);
    const renamed = at !== -1 && was.length === now.length && now.every((name, i) => i === at || name === was[i]);
    view = renamed ? { type: view.type, name: now[at] } : null;
    if (!view) say(`"${shown.name}" is not in the source, so everything is shown.`);
  }

  viewMenu.replaceChildren(new Option("Show everything", ""));
  for (const [type, heading] of [["flow", "Flows"], ["screen", "Screens"]]) {
    if (names[type].length === 0) continue;
    const group = document.createElement("optgroup");
    group.label = heading;
    group.append(...names[type].map((name) => new Option(name, viewKey({ type, name }))));
    viewMenu.append(group);
  }
  viewMenu.value = view ? viewKey(view) : "";
  viewMenu.hidden = names.flow.length + names.screen.length < 2;
  return view !== shown;
}

// A view as text, in the menu's values and at the end of a share link.
const viewKey = ({ type, name }) => `${type}/${encodeURIComponent(name)}`;
function viewFrom(key) {
  if (!key) return null;
  const slash = key.indexOf("/");
  return { type: key.slice(0, slash), name: decodeURIComponent(key.slice(slash + 1)) };
}

// One item per diagnostic, in the order the CLI prints them. An item with a
// line is a button that jumps there; "Empty document" has no line to jump to.
// The Problems tab counts them, in red when any is an error, so they are seen
// while the Structure tab is open.
function showDiagnostics(diagnostics) {
  noProblems.hidden = diagnostics.length > 0;
  problemCount.textContent = diagnostics.length || "";
  problemCount.classList.toggle("error", diagnostics.some((d) => !d.warning));
  problems.replaceChildren(...diagnostics.map((d) => {
    const row = document.createElement(d.line === undefined ? "div" : "button");
    row.className = d.warning ? "warning" : "error";
    row.append(span("kind", row.className));
    if (d.line !== undefined) {
      row.type = "button";
      row.append(span("where", `Line ${d.line}`));
      row.addEventListener("click", () => jumpToLine(d.line));
    }
    row.append(d.message);
    const item = document.createElement("li");
    item.append(row);
    return item;
  }));
}

function span(className, text) {
  const element = document.createElement("span");
  element.className = className;
  element.textContent = text;
  return element;
}

// Puts the cursor at the first non-blank character of a line and scrolls the
// line to the middle of the editor. A dimmed outline, or a problem listed
// before the last edit, can name a line the source no longer has: it goes to
// the last line.
function jumpToLine(to) {
  const lines = source.value.split("\n");
  const line = Math.min(to, lines.length);
  const start = lines.slice(0, line - 1).reduce((at, l) => at + l.length + 1, 0);
  const caret = start + lines[line - 1].match(/^\s*/)[0].length;
  source.focus();
  source.setSelectionRange(caret, caret);
  const height = parseFloat(getComputedStyle(source).lineHeight);
  source.scrollTop = (line - 1) * height - (source.clientHeight - height) / 2;
  markCaret();
}

function updateGutter() {
  const lines = source.value.split("\n").length;
  if (gutter.dataset.lines === String(lines)) return;
  gutter.dataset.lines = lines;
  gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join("\n");
}

// execCommand keeps the insertion on the textarea's undo stack; setRangeText
// is the fallback where it is unsupported, and fires no input event itself.
function insert(text) {
  if (document.execCommand("insertText", false, text)) return;
  source.setRangeText(text, source.selectionStart, source.selectionEnd, "end");
  source.dispatchEvent(new Event("input"));
}

// Tab indents. Escape, then Tab, leaves the editor as Tab normally would, so a
// keyboard user is never trapped in it.
let escaped = false;
source.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    escaped = true;
    return;
  }
  if (e.key === "Tab" && !escaped && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    insert(INDENT);
  }
  escaped = false;
});
source.addEventListener("blur", () => (escaped = false));

// --- Tabs --------------------------------------------------------------------

// The WAI-ARIA tabs pattern: only the selected tab is in the Tab order, the
// arrow keys and Home and End move between tabs, and a tab shows its panel as
// soon as it is focused.
function selectTab(tab) {
  for (const t of tabs) {
    const selected = t === tab;
    t.setAttribute("aria-selected", selected);
    t.tabIndex = selected ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !selected;
  }
  routeIfShown();
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (e) => {
    const at = tabs.indexOf(tab);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    next.focus();
    selectTab(next);
  });
}

// --- Divider -----------------------------------------------------------------

// The WAI-ARIA window splitter pattern. The separator's value is the editor's
// share, in percent, of the height it splits with the tab panel under it
// (playground.css, .divider): dragged, or moved by the arrow keys, and to
// either end by Home and End. Its limits keep each side at least 15% of that
// height, however short the window.
const editor = document.getElementById("editor");
const divider = document.getElementById("divider");
const SHARE = { min: 15, max: 85, step: 5, start: 50 };
let share;

function setShare(percent) {
  share = Math.min(SHARE.max, Math.max(SHARE.min, percent));
  editor.parentElement.style.setProperty("--editor-share", share);
  divider.setAttribute("aria-valuenow", Math.round(share));
}

divider.setAttribute("aria-valuemin", SHARE.min);
divider.setAttribute("aria-valuemax", SHARE.max);
setShare(SHARE.start);

divider.addEventListener("keydown", (e) => {
  const to = { ArrowUp: share - SHARE.step, ArrowDown: share + SHARE.step, Home: SHARE.min, End: SHARE.max }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  setShare(to);
});

// The capture keeps the drag going when the pointer leaves the thin divider.
// Cancelling pointerdown stops the drag selecting text, and also the focus a
// click would give, so the divider is focused by hand. `grab` is how far below
// the editor's bottom the divider was taken, so it does not jump to the pointer.
let grab = 0;
divider.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  grab = e.clientY - editor.getBoundingClientRect().bottom;
  divider.setPointerCapture(e.pointerId);
  divider.focus();
});
divider.addEventListener("pointermove", (e) => {
  if (!divider.hasPointerCapture(e.pointerId)) return;
  const top = editor.getBoundingClientRect().top;
  const split = editor.offsetHeight + document.querySelector(".tab-panel:not([hidden])").offsetHeight;
  setShare(((e.clientY - grab - top) / split) * 100);
});

// --- Structure ---------------------------------------------------------------

// An outline of the latest source that parsed, one row per node, which jumps
// to the node's line. A source that does not parse leaves the last outline in
// place, dimmed, as the preview is. The outline is rebuilt only when the parse
// changes; a collapsed block is remembered by its path of child indexes, so it
// stays collapsed while the source around it is edited.
const structure = document.getElementById("structure-panel");
const crumbs = document.createElement("nav");
crumbs.className = "crumbs";
crumbs.setAttribute("aria-label", "Path to the node at the caret");
const outlineBox = document.createElement("div"); // scrolls the outline under the type info
outlineBox.className = "outline";
outlineBox.append(...structure.childNodes); // the note shown until the source first parses
const collapsed = new Set();
let shown = ""; // the shown parse, as JSON
let roots = []; // the shown parse's top-level nodes
let itemOf = new Map(); // node -> its <li>, which holds its path as data-path

// The graph (Graph, below) is rebuilt with the outline, from the same nodes,
// so the caret finds its node in both.
function showStructure(ast) {
  structure.classList.toggle("stale", ast === null);
  graphPanel.classList.toggle("stale", ast === null);
  if (ast === null) return;
  const json = JSON.stringify(ast);
  if (json === shown) return markCaret();
  shown = json;
  roots = rootsOf(ast);
  itemOf = new Map();
  const tree = outline(roots, "");
  tree.className = "tree";
  tree.setAttribute("aria-label", "Outline");
  outlineBox.replaceChildren(tree);
  showGraph(roots);
  markCaret();
}

function outline(nodes, path) {
  const list = document.createElement("ul");
  nodes.forEach((node, i) => list.append(outlineItem(node, path ? `${path}.${i}` : String(i))));
  return list;
}

function outlineItem(node, path) {
  const item = document.createElement("li");
  item.dataset.path = path;
  itemOf.set(node, item);
  const row = document.createElement("div");
  row.className = "row";
  if (node.children.length > 0) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "toggle";
    toggle.setAttribute("aria-label", `Children of line ${node.line}`);
    toggle.addEventListener("click", () => setCollapsed(item, !collapsed.has(path)));
    row.append(toggle);
  } else {
    row.append(span("toggle", ""));
  }
  row.append(jumpButton(node, nodeText(node)));
  item.append(row);
  if (node.children.length > 0) {
    item.append(outline(node.children, path));
    setCollapsed(item, collapsed.has(path));
  }
  return item;
}

function setCollapsed(item, closed) {
  if (closed) collapsed.add(item.dataset.path);
  else collapsed.delete(item.dataset.path);
  item.classList.toggle("collapsed", closed);
  item.querySelector(":scope > .row > .toggle").setAttribute("aria-expanded", !closed);
}

// A row reads as the node's header does in the source: type, label, props,
// and its line number at the end.
function nodeText(node) {
  const words = [span("type", node.type)];
  if (node.label !== null) words.push(span("label", JSON.stringify(node.label)));
  const props = Object.entries(node.props)
    .map(([key, value]) => (value === true ? key : `${key}:${/^[\w.#-]+$/.test(value) ? value : JSON.stringify(value)}`));
  if (node.repeat > 1) props.push(`x:${node.repeat}`);
  if (props.length > 0) words.push(span("props", props.join(" ")));
  words.push(span("at", node.line));
  return words;
}

function jumpButton(node, content) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "jump";
  button.append(...content);
  button.addEventListener("click", () => jumpToLine(node.line));
  return button;
}

// The nodes from a root down to the one the line falls in. Where several nodes
// start on the line (`row { button "A" }`), the outermost of them is the one:
// tokens carry no column to choose by.
function pathAt(line) {
  const path = [];
  for (let nodes = roots, hit; (hit = nodes.find((n) => n.line <= line && line <= n.end)); nodes = hit.children)
    path.push(hit);
  while (path.length > 1 && path.at(-2).line === path.at(-1).line) path.pop();
  return path;
}

function caretLine() {
  return source.value.slice(0, source.selectionStart).split("\n").length;
}

// Highlights the node at the caret, opens the blocks around it, scrolls it
// into view within the outline, lays out the path to it above the outline, and
// describes its type.
function markCaret() {
  structure.querySelector(".current")?.classList.remove("current");
  structure.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const line = caretLine();
  const path = pathAt(line);
  showType(line, path);
  crumbs.replaceChildren(...path.map((node) => jumpButton(node, [span("type", node.type),
    ...(node.label === null ? [] : [span("label", JSON.stringify(node.label))])])));
  markGraphNode(path);
  const node = path.at(-1);
  if (!node) return;
  for (const ancestor of path.slice(0, -1)) setCollapsed(itemOf.get(ancestor), false);
  const item = itemOf.get(node);
  item.classList.add("current");
  item.querySelector(".jump").setAttribute("aria-current", "true");
  scrollIntoOutline(item.querySelector(".row"));
}

// By hand rather than scrollIntoView, which would also scroll the page when
// the panes stack on a narrow screen.
function scrollIntoOutline(row) {
  const top = row.offsetTop;
  const bottom = top + row.offsetHeight;
  if (top < outlineBox.scrollTop) outlineBox.scrollTop = top;
  else if (bottom > outlineBox.scrollTop + outlineBox.clientHeight)
    outlineBox.scrollTop = bottom - outlineBox.clientHeight;
}

// --- Type info ---------------------------------------------------------------

// What the type at the caret is and takes, as the reference words it
// (src/schema-text.js), with what this node writes marked beside each prop.
// The type is the first word of the caret's line, so it is described even
// while the source does not parse; on a line with no type word (a `}` or a
// blank line inside a block) it is the type of the node the line falls in.
// No type is in both vocabularies, so a word is looked up in either; the check
// under this note stops the page if one ever is.
// A <details>, so it can be folded away to give the outline the room; it keeps
// its summary and open state, and only its body is replaced.
const info = document.createElement("details");
info.className = "type-info";
info.open = true;
const infoTitle = document.createElement("summary");
const infoBody = document.createElement("div");
info.append(infoTitle, infoBody);
info.hidden = true;
structure.replaceChildren(crumbs, info, outlineBox);

const inBoth = Object.keys(registry).filter((type) => type in vocabulary);
if (inBoth.length > 0) throw new Error(`types in both vocabularies: ${inBoth.join(", ")}`);
const entryOf = (type) => registry[type] ?? vocabulary[type];

function showType(line, path) {
  const word = source.value.split("\n")[line - 1]?.match(/^\s*([^\s{}#"]+)/)?.[1];
  const node = path.at(-1);
  const type = word ?? node?.type;
  info.hidden = type === undefined;
  if (type === undefined) return;
  const entry = entryOf(type);
  infoTitle.replaceChildren(span("type", type), entry && entry.role !== type ? span("role", entry.role) : "");
  if (!entry) {
    infoBody.replaceChildren(paragraph(`\`${type}\` is not a type.`));
    return;
  }
  // The node is this type's instance only when the line is its own, or a line
  // inside its block with no type word of its own.
  const here = node?.type === type && (node.line === line || word === undefined) ? node : null;
  const parent = here && path.at(-2);
  const parts = [paragraph(entry.doc), code(synopsis(type, entry))];
  parts[1].className = "synopsis";
  if (entry.label !== "none") {
    const unwritten = entry.labelDefault === undefined ? "" : ` Unwritten, "${entry.labelDefault}".`;
    parts.push(paragraph(`Label: ${entry.labelDoc}${unwritten}`, here?.label ?? undefined));
  }
  const flags = Object.fromEntries((entry.flags ?? []).map((f) => [f, STATE_FLAGS[f]]));
  parts.push(...propList(null, { ...entry.props, ...flags }, here));
  const fromParent = parent && entryOf(parent.type)?.childProps;
  if (fromParent) parts.push(...propList(`In a \`${parent.type}\`, it also takes:`, fromParent, here));
  if (entry.childProps) parts.push(...propList("Its children take:", entry.childProps, null));
  infoBody.replaceChildren(...parts);
}

// One item per prop: its name, what it takes, and what this node writes for
// it, then its doc and what it is unwritten.
function propList(heading, props, here) {
  if (Object.keys(props).length === 0) return [];
  const list = document.createElement("ul");
  list.className = "props-list";
  for (const [key, schema] of Object.entries(props)) {
    const item = document.createElement("li");
    const head = document.createElement("div");
    head.append(...prose(propName(key, schema)), " ", span("takes", ""));
    head.lastChild.append(...prose(valueText(schema)));
    const value = here?.props[key];
    if (value !== undefined) {
      head.append(span("written", "here: "));
      head.lastChild.append(code(value === true ? "written" : String(value)));
      item.classList.add("is-written");
    }
    item.append(head, paragraph(schema.doc));
    if (schema.type !== "flag") item.append(paragraph(`Unwritten: ${unwrittenText(schema)}`));
    list.append(item);
  }
  return heading ? [paragraph(heading), list] : [list];
}

// A doc's markdown: `code` becomes <code>; a link, whose target is a heading
// of the reference rather than of this page, keeps only its text.
function prose(text) {
  return text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((part) => {
    if (part.startsWith("`")) return code(part.slice(1, -1));
    const link = part.match(/^\[([^\]]+)\]\(/);
    return link ? link[1] : part;
  });
}

function paragraph(text, written) {
  const p = document.createElement("p");
  p.append(...prose(text));
  if (written !== undefined) {
    p.append(" ", span("written", "here: "));
    p.lastChild.append(code(JSON.stringify(written)));
  }
  return p;
}

function code(text) {
  const element = document.createElement("code");
  element.textContent = text;
  return element;
}

for (const event of ["click", "keyup"]) source.addEventListener(event, markCaret);

// --- Graph -------------------------------------------------------------------

// Each flow of the latest source that parsed, as a graph: its nodes as boxes in
// the flow page's grid (placeNodes), its edges routed between them as
// src/flow/draw.js routes the flow page's. A box jumps to its node's line, and
// the box of the node at the caret is highlighted. The browser lays the boxes
// out and the edges are routed from where they land; a hidden panel measures
// as zero, so a flow built while the panel is hidden is routed when it shows.
const graphPanel = document.getElementById("graph-panel");
const SVG = "http://www.w3.org/2000/svg";
const LOOP = 12; // how far an edge from a node to itself reaches out of it
const STUB = 12; // the length of an edge to a name no node has, inside the row gap
let boxOf = new Map(); // node -> its box
let unrouted = []; // flows built while the panel was hidden

function showGraph(roots) {
  boxOf = new Map();
  const flows = roots.filter((r) => r.type === "flow").map(graphFlow);
  if (flows.length === 0) {
    const note = paragraph("This source has no flow.");
    note.className = "empty";
    graphPanel.replaceChildren(note);
  } else {
    graphPanel.replaceChildren(...flows.map((f) => f.element));
  }
  unrouted = flows;
  routeIfShown();
}

function routeIfShown() {
  if (graphPanel.hidden) return;
  unrouted.forEach(route);
  unrouted = [];
}

// One flow: its header row, which jumps to the flow's line, then its grid
// under an edge layer the size of the flow.
function graphFlow(flow) {
  const { nodes, edges } = flowGraph(flow);
  const grid = document.createElement("div");
  grid.className = "graph-grid";
  const colOf = new Map();
  for (const { col, row, nodes: placed } of placeGraph(flow, nodes)) {
    const cell = document.createElement("div");
    cell.className = "graph-cell";
    cell.style.gridArea = `${row + 1} / ${col + 1}`;
    for (const { node } of placed) {
      colOf.set(node, col);
      cell.append(graphNode(node));
    }
    grid.append(cell);
  }
  const svg = document.createElementNS(SVG, "svg");
  svg.classList.add("graph-edges");
  const element = document.createElement("section");
  element.className = "graph-flow";
  // The edge layer comes before the grid, so the boxes are drawn over it: an
  // edge that crosses a column passes behind the boxes in it.
  element.append(jumpButton(flow, nodeText(flow)), svg, grid);
  return { element, svg, edges, colOf };
}

// placeNodes places every child of each stage as written, so it is given only
// the graph's nodes, each without a row: the validator rejects. Each stands in
// for its node, which it carries.
function placeGraph(flow, nodes) {
  const keep = new Set(nodes);
  const stages = flow.children.filter((c) => c.type === "stage").map((stage) => ({
    children: stage.children.filter((n) => keep.has(n)).map((node) => {
      const row = node.props.row;
      return { type: node.type, props: { row: Number.isInteger(row) && row >= 1 ? row : undefined }, node };
    }),
  }));
  return placeNodes({ children: stages }).cells;
}

function graphNode(node) {
  const box = document.createElement("button");
  box.type = "button";
  box.className = `graph-node graph-${node.type}`;
  box.textContent = String(node.props.caption ?? node.label);
  box.title = `${node.type} "${node.label}", line ${node.line}`;
  box.addEventListener("click", () => jumpToLine(node.line));
  boxOf.set(node, box);
  return box;
}

// The node at the caret is the innermost one on its path that has a box, so
// the caret on a `to` or a `note` marks the node they are in.
function markGraphNode(path) {
  const old = graphPanel.querySelector(".graph-node.current");
  old?.classList.remove("current");
  old?.removeAttribute("aria-current");
  const box = boxOf.get(path.findLast((n) => boxOf.has(n)));
  if (!box) return;
  box.classList.add("current");
  box.setAttribute("aria-current", "true");
  if (!graphPanel.hidden) scrollIntoGraph(box);
}

function scrollIntoGraph(box) {
  const view = graphPanel.getBoundingClientRect();
  const r = box.getBoundingClientRect();
  if (r.top < view.top) graphPanel.scrollTop -= view.top - r.top;
  else if (r.bottom > view.bottom) graphPanel.scrollTop += r.bottom - view.bottom;
  if (r.left < view.left) graphPanel.scrollLeft -= view.left - r.left;
  else if (r.right > view.right) graphPanel.scrollLeft += r.right - view.right;
}

// Routes a flow's edges from where its boxes landed. As on the flow page, an
// edge between two nodes of one column drops or climbs straight, and any other
// goes out of a side of its source, through a lane of the gap beside its
// target, into the target's near side. Unlike the flow page, an edge may go
// back to an earlier column: it leaves by the left and enters by the right.
function route({ element, svg, edges, colOf }) {
  const origin = element.getBoundingClientRect();
  const boxIn = (node) => {
    const r = boxOf.get(node).getBoundingClientRect();
    return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
  };
  const gaps = new Map(); // the gap's column on its left -> the edges crossing it
  const placed = [];
  const broken = new Map(); // a node -> its edges to names no node has
  for (const e of edges) {
    if (e.target === null) {
      if (!broken.has(e.source)) broken.set(e.source, []);
      broken.get(e.source).push(e);
      continue;
    }
    const source = boxIn(e.source);
    const target = boxIn(e.target);
    const from = colOf.get(e.source);
    const to = colOf.get(e.target);
    if (e.source === e.target) placed.push({ e, ...loop(source) });
    else if (from === to) placed.push({ e, ...straight(source, target) });
    else {
      const crossing = { e, ...elbow(source, target, to > from) };
      const gap = to > from ? to - 1 : to;
      if (!gaps.has(gap)) gaps.set(gap, []);
      gaps.get(gap).push(crossing);
      placed.push(crossing);
    }
  }
  for (const group of gaps.values()) lanes(group);
  for (const { e, d, labelAt } of placed) {
    svg.append(svgEl("path", { class: "graph-edge", d, "marker-end": "url(#graph-arrow)" }));
    const label = e.edge.props.label;
    if (label === undefined) continue;
    const text = document.createElement("div");
    text.className = "graph-edge-label";
    text.textContent = String(label);
    text.style.left = `${labelAt.x}px`;
    text.style.top = `${labelAt.y}px`;
    element.append(text);
  }
  for (const [node, list] of broken) stubs(svg, boxIn(node), list);
}

function straight(source, target) {
  const x = source.x + source.w / 2;
  const down = target.y > source.y;
  const start = down ? source.y + source.h : source.y;
  const end = down ? target.y : target.y + target.h;
  return { d: `M${x} ${start}V${end}`, labelAt: { x, y: (start + end) / 2 } };
}

function loop(box) {
  const x = box.x + box.w;
  const top = box.y + box.h / 3;
  const bottom = box.y + (2 * box.h) / 3;
  return { d: `M${x} ${top}H${x + LOOP}V${bottom}H${x}`, labelAt: { x: x + LOOP, y: top } };
}

// The ends of an edge that crosses a gap, level where the start lies beside
// the target, and otherwise into the target's middle. `left` and `right` are
// where it enters and leaves the gap, whichever way it runs.
function elbow(source, target, forward) {
  const start = { x: forward ? source.x + source.w : source.x, y: source.y + source.h / 2 };
  const beside = start.y > target.y && start.y < target.y + target.h;
  const end = { x: forward ? target.x : target.x + target.w, y: beside ? start.y : target.y + target.h / 2 };
  return { start, end, left: Math.min(start.x, end.x), right: Math.max(start.x, end.x) };
}

// As draw.js's lanes: each edge that climbs or drops in a gap gets its own
// lane, spread evenly across the gap, the longest climbs nearest the gap's
// left, so a shorter edge's horizontals do not cross a longer one's vertical.
function lanes(group) {
  const left = Math.max(...group.map((e) => e.left));
  const right = Math.min(...group.map((e) => e.right));
  const at = (i, n) => left + ((i + 1) * (right - left)) / (n + 1);
  const climbing = group.filter((e) => e.start.y !== e.end.y)
    .sort((a, b) => Math.abs(b.end.y - b.start.y) - Math.abs(a.end.y - a.start.y));
  for (const e of group) e.laneX = at(0, 1);
  climbing.forEach((e, i) => (e.laneX = at(i, climbing.length)));
  for (const e of group) {
    e.d = `M${e.start.x} ${e.start.y}H${e.laneX}V${e.end.y}H${e.end.x}`;
    e.labelAt = { x: e.laneX, y: e.end.y };
  }
}

// A node's edges to names no node has: short red stubs down out of its bottom,
// right of the middle an edge to its column leaves by, a cross's width apart,
// each ending in a cross and naming the missing node on hover.
function stubs(svg, box, list) {
  list.forEach((e, i) => {
    const x = box.x + box.w / 2 + 8 * (i + 1);
    const y = box.y + box.h + STUB;
    const d = `M${x} ${box.y + box.h}V${y}M${x - 3} ${y - 3}l6 6M${x - 3} ${y + 3}l6 -6`;
    const stub = svgEl("g", { class: "graph-broken" });
    const title = svgEl("title", {});
    title.textContent = `no node named '${e.edge.label}', line ${e.edge.line}`;
    stub.append(title, svgEl("path", { class: "hit", d }), svgEl("path", { d }));
    svg.append(stub);
  });
}

function svgEl(name, attrs) {
  const el = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

// --- Share links -------------------------------------------------------------

// A link's hash is "#<stop>/<source>", the source deflated and then
// base64url-encoded so it survives in a URL, then "/<type>/<name>" when one
// screen or flow is shown.
async function linkFor(text, stop, view) {
  const bytes = await transform(new TextEncoder().encode(text), new CompressionStream("deflate-raw"));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const data = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${location.href.split("#")[0]}#${stop}/${data}${view ? `/${viewKey(view)}` : ""}`;
}

// Throws on a hash that is not a link this page wrote.
async function readLink(hash) {
  const [, stop, data, key] = hash.match(/^#(\w+)\/([\w-]+)(?:\/((?:flow|screen)\/.+))?$/) ?? [];
  if (!radios.some((radio) => radio.value === stop)) throw new Error(`not a link: ${hash}`);
  const binary = atob(data.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const text = new TextDecoder("utf-8", { fatal: true })
    .decode(await transform(bytes, new DecompressionStream("deflate-raw")));
  return { stop, text, view: viewFrom(key) };
}

async function transform(bytes, stream) {
  const piped = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(piped).arrayBuffer());
}

async function openLink() {
  let link;
  try {
    link = await readLink(location.hash);
  } catch {
    say("This link is damaged, so it could not be opened.");
    return false;
  }
  fidelity = link.stop;
  radios.find((radio) => radio.value === link.stop).checked = true;
  show(link.text, link.view);
  return true;
}

// A source opened from a link stays in the address bar until the page changes,
// so a reload shows the link again. The first change makes the source the
// visitor's own: the link leaves the address bar and the source is autosaved.
function claim() {
  if (location.hash) history.replaceState(null, "", location.href.split("#")[0]);
  try {
    localStorage.setItem(SAVE_KEY, source.value);
  } catch {
    // Storage can be off (private windows, blocked site data); the page works without it.
  }
}

function saved() {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

let noticeTimer;
function say(text) {
  notice.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.textContent = ""), 5000);
}

// --- Toolbar -----------------------------------------------------------------

document.getElementById("copy-link").addEventListener("click", async () => {
  const url = await linkFor(source.value, fidelity, view);
  try {
    await navigator.clipboard.writeText(url);
    say("Link copied.");
  } catch {
    // No clipboard access (an insecure origin, or permission refused).
    history.replaceState(null, "", url);
    say("Could not copy. The link is in the address bar.");
  }
});

// Downloads exactly what the CLI would write for this source, stop and view.
downloadButton.addEventListener("click", () => {
  clearTimeout(timer);
  renderPreview(); // the source may have changed since the last render
  if (downloadButton.disabled) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([preview.srcdoc], { type: "text/html" }));
  a.download = "cyanotype.html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href));
});

// Selecting all and inserting keeps the replaced source on the undo stack, so
// Ctrl+Z brings it back.
picker.addEventListener("change", () => {
  const name = picker.value;
  if (!name) return;
  view = null;
  source.focus();
  source.select();
  insert(examples[name]);
  source.setSelectionRange(0, 0);
  source.scrollTop = 0;
  picker.value = name; // inserting cleared it, as any edit does
  clearTimeout(timer);
  renderPreview();
});

viewMenu.addEventListener("change", () => {
  view = viewFrom(viewMenu.value);
  claim();
  preview.contentWindow.scrollTo(0, 0); // another view is another page, so it opens at its top
  renderPreview();
});

for (const radio of radios)
  radio.addEventListener("change", () => {
    fidelity = radio.value;
    claim();
    renderPreview();
  });

// --- Editor ------------------------------------------------------------------

source.addEventListener("input", () => {
  picker.value = ""; // the source may no longer be the example it names
  updateGutter();
  claim();
  clearTimeout(timer);
  timer = setTimeout(renderPreview, DELAY);
});
source.addEventListener("scroll", () => (gutter.scrollTop = source.scrollTop));

function show(text, shown = null) {
  view = shown;
  picker.value = "";
  source.value = text;
  updateGutter();
  renderPreview();
}

// --- Start -------------------------------------------------------------------

// A label is the file name, without its folder or ".ui", cut to LABEL_MAX
// characters so the longest one does not set the picker's width. The option's
// title holds the full path.
for (const name of Object.keys(examples)) {
  const file = name.split("/").pop().replace(/\.ui$/, "");
  const label = file.length > LABEL_MAX ? file.slice(0, LABEL_MAX) + "…" : file;
  const option = new Option(label, name);
  option.title = name;
  picker.add(option);
}

// A link wins over the autosaved source, which wins over the default example,
// so a shared link always shows what its sender meant.
(async () => {
  if (location.hash && (await openLink())) return;
  show(saved() ?? examples[DEFAULT_EXAMPLE]);
})();
window.addEventListener("hashchange", () => location.hash && openLink());
