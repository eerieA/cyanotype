// Validator for a file that holds flows: its screens are checked against the
// component registry and its flows against Layer 2's vocabulary, both by
// validate.js, and then every name a flow uses is resolved. A name that
// resolves to nothing, or to more than one thing, is reported here with its
// line, so the flow page never loads with an edge it cannot place.

const { validate } = require("../validate");
const { registry } = require("../components/registry");
const { rootsOf } = require("../parser");
const { vocabulary } = require("./vocabulary");

// A file is a flow file when any of its roots is a flow.
const isFlowFile = (ast) => rootsOf(ast).some((r) => r.type === "flow");

function validateFlowFile(ast) {
  const diagnostics = [];
  const report = (node, message) => diagnostics.push({ line: node.line, message });
  const warn = (node, message) => diagnostics.push({ line: node.line, message, warning: true });

  const screens = new Map();
  for (const root of rootsOf(ast)) {
    if (root.type === "flow") {
      diagnostics.push(...validate(root, vocabulary));
      continue;
    }
    diagnostics.push(...validate(root));
    if (root.type !== "screen" || root.label === null) continue;
    const first = screens.get(root.label);
    if (first) report(root, `a screen named '${root.label}' is already defined on line ${first.line}`);
    else screens.set(root.label, root);
  }

  for (const root of rootsOf(ast))
    if (root.type === "flow") resolveFlow(root, screens, report, warn);

  return diagnostics.sort((a, b) => a.line - b.line);
}

// The flow's nodes are walked by type, so a node in the wrong place, which
// validate() has already reported, is skipped here rather than resolved.
const NODE_TYPES = ["step", "decision", "terminal"];

// A flow as a graph, read from its AST whether or not it validates, so the
// playground draws the graph the validator checks:
//   nodes   each stage's steps, decisions and terminals that have a name, in source order
//   byName  each name's first node
//   edges   each named `to` in a node, as { source, edge, target }: the node it
//           leaves, the `to` itself, and the node it names, or null if none has that name
function flowGraph(flow) {
  const nodes = flow.children
    .filter((c) => c.type === "stage")
    .flatMap((stage) => stage.children.filter((c) => NODE_TYPES.includes(c.type) && c.label !== null));
  const byName = new Map();
  for (const node of nodes) if (!byName.has(node.label)) byName.set(node.label, node);
  const edges = nodes.flatMap((source) => source.children
    .filter((c) => c.type === "to" && c.label !== null)
    .map((edge) => ({ source, edge, target: byName.get(edge.label) ?? null })));
  return { nodes, byName, edges };
}

function resolveFlow(flow, screens, report, warn) {
  const { nodes, byName, edges } = flowGraph(flow);

  for (const node of nodes) {
    const first = byName.get(node.label);
    if (first !== node) report(node, `'${node.label}' is already a node in this flow, on line ${first.line}`);
    if (node.type === "step" && !screens.has(node.label)) report(node, `no screen named '${node.label}' in this file`);
    const whole = written(node.props["part-of"]);
    if (typeof whole === "string" && (whole === node.label || !screens.has(whole)))
      report(node, `part-of: names no other screen in this file: '${whole}'`);
    const place = written(node.props.into);
    if (typeof place === "string") {
      const problem = whole === undefined
        ? "into: on a step says where in its part-of: screen it goes, and this step has no part-of:"
        : screens.has(whole) && elementProblem(screens.get(whole), place);
      if (problem) report(node, problem);
    }
    const row = node.props.row;
    if (typeof row === "number" && !(Number.isInteger(row) && row >= 1))
      report(node, `row must be a whole number from 1`);
  }
  checkDrawnText(nodes, byName, report, warn);

  for (const { source, edge, target } of edges) {
    if (target === null) report(edge, `no node named '${edge.label}' in this flow`);
    const into = written(edge.props.into);
    if (typeof into === "string" && target !== null) {
      const screen = screens.get(target.label);
      const problem = target.type !== "step"
        ? `into: names a place in a screen, and '${target.label}' is a ${target.type}; an edge to it ends at the whole node`
        : screen && elementProblem(screen, into);
      if (problem) report(edge, problem);
    }
    const from = written(edge.props.from);
    if (typeof from !== "string") continue;
    if (source.type !== "step") {
      report(edge, `from: names a place in a screen, and only a step has a screen; an edge from a ${source.type} leaves the whole node`);
      continue;
    }
    const screen = screens.get(source.label);
    const problem = screen && elementProblem(screen, from);
    if (problem) report(edge, problem);
  }
}

// A text prop as the author wrote it: the parser reads a word of digits as a
// number (`from:5`), which the validator accepts where text goes, but a name or
// a label it is compared with is always a string.
const written = (value) => (typeof value === "number" ? String(value) : value);

// component-scope.md §7: two nodes drawing the same text may be one node drawn
// twice, so the later one is warned about unless its like: names a node that
// draws the same text. A warning does not stop the compile.
const drawnText = (node) => written(node.props.caption) ?? node.label;

function checkDrawnText(all, nodes, report, warn) {
  const firstDrawing = new Map();
  for (const node of all) {
    const text = drawnText(node);
    const like = written(node.props.like);
    if (typeof like === "string") {
      const twin = nodes.get(like);
      if (!twin || twin === node) report(node, `like: names no other node in this flow: '${like}'`);
      else if (drawnText(twin) !== text) report(node, `like: names '${like}', which draws "${drawnText(twin)}", not "${text}"`);
    }
    const first = firstDrawing.get(text);
    if (!first) firstDrawing.set(text, node);
    else if (typeof like !== "string")
      warn(node, `'${first.label}' on line ${first.line} also draws "${text}"; `
        + `if they are one node, write it once, and if not, add like:"${first.label}"`);
  }
}

// ADR-006: what a from: or into: quotes must be the label of exactly one element
// the author wrote in the screen, or the name: of one region, matched whole. The
// parser drops quotes, so the two cannot be told apart, and both are looked
// among at once. A label met only in x: copies names N elements from one source
// line, so the author is asked to write it out. An
// icon's label is a name the screen never draws as text, which is what the
// page's script finds a control by, so it is no match for one. Nor is anything
// inside an element that draws its children only when `open`, and is not.
function elementProblem(screen, label) {
  const single = [];
  const copied = [];
  const icons = [];
  const hiddenBy = []; // for each match that is not drawn, the outermost unopened element around it
  const walk = (node, inCopies, unopened) => {
    const copies = inCopies || node.repeat > 1;
    if (node.label === label || written(node.props.name) === label) {
      if (node.type === "icon") icons.push(node);
      else if (unopened) hiddenBy.push(unopened);
      else (copies ? copied : single).push(node);
    }
    const hides = registry[node.type]?.flags?.includes("open") && !node.props.open;
    node.children.forEach((c) => walk(c, copies, unopened ?? (hides ? node : null)));
  };
  screen.children.forEach((c) => walk(c, false, null));

  const where = `in screen '${screen.label}'`;
  if (single.length + copied.length === 0 && hiddenBy.length > 0) {
    const { type, label: title, line } = hiddenBy[0];
    return `"${label}" ${where} is not drawn, because it is inside ${type} "${title}" on line ${line}, which is not 'open'`;
  }
  if (single.length + copied.length === 0 && icons.length > 0)
    return `"${label}" ${where} is an icon, which draws no text to find it by; use a control with a label, such as a button`;
  if (single.length + copied.length === 0) return `no element ${where} is labelled or named "${label}"`;
  if (single.length === 0)
    return `"${label}" is only in x: copies ${where}; write the one that is meant out on its own`;
  if (single.length + copied.length > 1)
    return `more than one element ${where} is labelled or named "${label}"; it must be exactly one`;
  return null;
}

module.exports = { isFlowFile, validateFlowFile, flowGraph };
