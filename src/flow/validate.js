// Validator for a file that holds flows: its screens are checked against the
// component registry and its flows against Layer 2's vocabulary, both by
// validate.js, and then every name a flow uses is resolved. A name that
// resolves to nothing, or to more than one thing, is reported here with its
// line, so the flow page never loads with an edge it cannot place.

const { validate } = require("../validate");
const { vocabulary } = require("./vocabulary");

const rootsOf = (ast) => (ast.type === "__root__" ? ast.children : [ast]);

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

function resolveFlow(flow, screens, report, warn) {
  const all = flow.children
    .filter((c) => c.type === "stage")
    .flatMap((stage) => stage.children.filter((c) => NODE_TYPES.includes(c.type) && c.label !== null));

  const nodes = new Map();
  for (const node of all) {
    const first = nodes.get(node.label);
    if (first) report(node, `'${node.label}' is already a node in this flow, on line ${first.line}`);
    else nodes.set(node.label, node);
    if (node.type === "step" && !screens.has(node.label)) report(node, `no screen named '${node.label}' in this file`);
    const row = node.props.row;
    if (typeof row === "number" && !(Number.isInteger(row) && row >= 1))
      report(node, `row must be a whole number from 1`);
  }
  checkDrawnText(all, nodes, report, warn);

  for (const node of all)
    for (const edge of node.children.filter((c) => c.type === "to" && c.label !== null)) {
      if (!nodes.has(edge.label)) report(edge, `no node named '${edge.label}' in this flow`);
      if (typeof edge.props.from !== "string") continue;
      if (node.type !== "step") {
        report(edge, `from: names a control, and only a step has controls; an edge from a ${node.type} leaves the whole node`);
        continue;
      }
      const screen = screens.get(node.label);
      const problem = screen && sourceProblem(screen, edge.props.from);
      if (problem) report(edge, problem);
    }
}

// component-scope.md §7: two nodes drawing the same text may be one node drawn
// twice, so the later one is warned about unless its like: names a node that
// draws the same text. A warning does not stop the compile.
const drawnText = (node) => node.props.caption ?? node.label;

function checkDrawnText(all, nodes, report, warn) {
  const firstDrawing = new Map();
  for (const node of all) {
    const text = drawnText(node);
    const like = node.props.like;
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

// ADR-006: the quoted label must name exactly one element the author wrote in
// the source screen, matched whole. A label met only in x: copies names N
// elements from one source line, so the author is asked to write it out.
function sourceProblem(screen, label) {
  const written = [];
  const copied = [];
  const walk = (node, inCopies) => {
    const copies = inCopies || node.repeat > 1;
    if (node.label === label) (copies ? copied : written).push(node);
    node.children.forEach((c) => walk(c, copies));
  };
  screen.children.forEach((c) => walk(c, false));

  const where = `in screen '${screen.label}'`;
  if (written.length + copied.length === 0) return `no element ${where} is labelled "${label}"`;
  if (written.length === 0)
    return `"${label}" is only in x: copies ${where}; write the addressed item out to draw an edge from it`;
  if (written.length + copied.length > 1)
    return `more than one element ${where} is labelled "${label}"; an edge needs exactly one`;
  return null;
}

module.exports = { isFlowFile, validateFlowFile };
