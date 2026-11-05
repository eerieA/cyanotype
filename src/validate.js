// Validator: AST + registry -> diagnostics.
//
// Catches, with a source line, what the renderer would otherwise throw on with
// no line (an unknown type) or pass through silently (an unknown prop, a bad
// value, a label or children the type does not take). Every problem in the
// document is reported, not just the first. The AST is read, never changed.

const { registry } = require("./components/registry");

function validate(ast) {
  const diagnostics = [];
  const report = (node, message) => diagnostics.push({ line: node.line, message });

  function visit(node) {
    if (node.type === "__root__") return node.children.forEach(visit);

    const entry = registry[node.type];
    if (!entry) {
      report(node, `unknown type '${node.type}'`);
      return; // without an entry there is nothing to check its props or children against
    }

    checkLabel(node, entry, report);
    checkProps(node, entry, report);
    checkChildren(node, entry, report);
    node.children.forEach(visit);
  }

  visit(ast);
  return diagnostics;
}

function checkLabel(node, entry, report) {
  if (entry.label === "none" && node.label !== null)
    report(node, `'${node.type}' takes no label`);
  if (entry.label === "required" && node.label === null)
    report(node, `'${node.type}' needs a label`);
}

function checkProps(node, entry, report) {
  for (const [key, value] of Object.entries(node.props)) {
    const schema = entry.props[key];
    if (!schema) {
      report(node, `'${node.type}' has no prop '${key}'`);
      continue;
    }
    const problem = valueProblem(schema, value);
    if (problem) report(node, `'${node.type}' prop '${key}' ${problem}`);
  }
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
  }
}

function checkChildren(node, entry, report) {
  if (entry.children === false && node.children.length > 0)
    report(node, `'${node.type}' takes no children`);
}

module.exports = { validate };
