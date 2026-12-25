// Validator: AST + vocabulary -> diagnostics. The vocabulary is the component
// registry unless a caller passes another: Layer 2 checks a flow's nodes here
// against its own table (flow/vocabulary.js).
//
// Catches, with a source line, what the renderer would otherwise throw on with
// no line (an unknown type) or pass through silently (an unknown prop, a bad
// value, a label or children the type does not take). Every problem in the
// document is reported, not just the first. The AST is read, never changed.
//
// Most checks need only the node and its entry. The rest need context, which
// the walk carries down: the parent's entry, for the props a parent grants its
// children (`childProps`), whether any ancestor repeats, for `varies`, and the
// region names met so far in the same screen, which must be unique.

const { registry, STATE_FLAGS } = require("./components/registry");

function validate(ast, vocabulary = registry) {
  const diagnostics = [];
  const report = (node, message) => diagnostics.push({ line: node.line, message });

  function visit(node, parentEntry, inRepeat, names) {
    if (node.type === "__root__")
      return node.children.forEach((c) => visit(c, null, false, new Map()));

    const entry = vocabulary[node.type];
    if (!entry) {
      report(node, `unknown type '${node.type}'`);
      return; // without an entry there is nothing to check its props or children against
    }

    // A node's own x: counts: its copies are the subtree that repeats.
    const repeated = inRepeat || node.repeat > 1;

    checkLabel(node, entry, report);
    checkProps(node, entry, parentEntry, vocabulary, report);
    checkChildren(node, entry, report);
    checkRepeat(node, entry, repeated, report);
    checkName(node, entry, repeated, names, report);
    if (node.props.open === true && node.props.closed === true && entry.flags?.includes("closed"))
      report(node, `'${node.type}' cannot be both 'open' and 'closed'`);
    node.children.forEach((c) => visit(c, entry, repeated, names));
  }

  visit(ast, null, false, new Map());
  return diagnostics;
}

function checkLabel(node, entry, report) {
  if (entry.label === "none" && node.label !== null)
    report(node, `'${node.type}' takes no label`);
  if (entry.label === "required" && node.label === null)
    report(node, `'${node.type}' needs a label`);
}

function checkProps(node, entry, parentEntry, vocabulary, report) {
  for (const [key, value] of Object.entries(node.props)) {
    const schema =
      entry.props[key] ??
      (entry.flags?.includes(key) ? STATE_FLAGS[key] : undefined) ??
      parentEntry?.childProps?.[key];
    if (!schema) {
      report(node, missingPropMessage(node, key, vocabulary));
      continue;
    }
    const problem = valueProblem(schema, value);
    if (problem) report(node, `'${node.type}' prop '${key}' ${problem}`);
  }
}

// A prop some parent grants is misplaced rather than unknown, and saying which
// parent grants it is the useful half of the message.
function missingPropMessage(node, key, vocabulary) {
  const grantors = Object.keys(vocabulary).filter((t) => vocabulary[t].childProps?.[key]);
  if (grantors.length === 0) return `'${node.type}' has no prop '${key}'`;
  const parents = grantors.map((t) => `'${t}'`).join(" or ");
  return `'${key}' is valid only on a direct child of ${parents}`;
}

function checkRepeat(node, entry, repeated, report) {
  // x: stands for "and more of these" within a screen; N identical copies of a
  // whole screen say nothing that one copy does not, and a flow's nodes are
  // named, so a copy would repeat a name.
  if ((entry.role === "screen" || entry.role === "flow") && node.repeat > 1)
    report(node, `'${node.type}' cannot take x:`);
  // Outside a repeated subtree there is only one copy, so nothing can vary.
  if (node.props.varies === true && !repeated)
    report(node, `'varies' is valid only beneath an x:`);
}

// A region's name: stands for one region of its screen, so it is written once,
// and not beneath an x:, which draws it again in every copy.
function checkName(node, entry, repeated, names, report) {
  const { name } = node.props;
  if (!entry.props.name || name === undefined || name === true) return;
  if (repeated) report(node, `name: cannot be used beneath an x:, whose copies would all be named '${name}'`);
  const first = names.get(String(name));
  if (first) report(node, `a region named '${name}' is already in this screen, on line ${first.line}`);
  else names.set(String(name), node);
}

// The parser turns a bare word into `true`, a numeric value into a number, and
// anything else into a string. Each schema accepts the forms it can render.
function valueProblem(schema, value) {
  if (schema.enum)
    return schema.enum.includes(value) ? null : `must be one of ${schema.enum.join(", ")}`;
  switch (schema.type) {
    case "flag":
      return value === true ? null : "is a flag and takes no value";
    case "number":
      return typeof value === "number" ? null : "must be a number";
    case "string":
      return value === true ? "needs a value" : null;
    default:
      throw new Error(`a schema's type is "${schema.type}", which is not flag, number or string`);
  }
}

function checkChildren(node, entry, report) {
  if (entry.children === false && node.children.length > 0)
    report(node, `'${node.type}' takes no children`);
  if (typeof entry.children === "number" && node.children.length > entry.children)
    report(node, `'${node.type}' takes at most ${entry.children} child${entry.children === 1 ? "" : "ren"}`);
  if (Array.isArray(entry.children))
    for (const child of node.children)
      if (!entry.children.includes(child.type))
        report(child, `'${node.type}' takes only ${entry.children.map((t) => `'${t}'`).join(", ")} children`);
}

module.exports = { validate };
