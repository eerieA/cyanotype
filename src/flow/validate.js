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
    if (root.type === "flow") resolveFlow(root, screens, report);

  return diagnostics.sort((a, b) => a.line - b.line);
}

// The flow's nodes are walked by type, so a node in the wrong place, which
// validate() has already reported, is skipped here rather than resolved.
function resolveFlow(flow, screens, report) {
  const steps = flow.children
    .filter((c) => c.type === "stage")
    .flatMap((stage) => stage.children.filter((c) => c.type === "step" && c.label !== null));

  const nodes = new Map();
  for (const step of steps) {
    const first = nodes.get(step.label);
    if (first) report(step, `'${step.label}' is already a node in this flow, on line ${first.line}`);
    else nodes.set(step.label, step);
    if (!screens.has(step.label)) report(step, `no screen named '${step.label}' in this file`);
  }

  for (const step of steps)
    for (const edge of step.children.filter((c) => c.type === "to" && c.label !== null)) {
      if (!nodes.has(edge.label)) report(edge, `no node named '${edge.label}' in this flow`);
      const screen = screens.get(step.label);
      if (typeof edge.props.from === "string" && screen) {
        const problem = sourceProblem(screen, edge.props.from);
        if (problem) report(edge, problem);
      }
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
