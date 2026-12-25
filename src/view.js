// A view: the one screen or flow of a file to draw, as { type, name }, or null
// for the whole file. Like the fidelity stop it is chosen when compiling and is
// never written in the source (docs/engineering/component-scope.md §4.1).

const { rootsOf } = require("./parser");

// The types a view can be of. Each has its own option on the command line, since
// a flow and a screen may share a name.
const VIEW_TYPES = ["flow", "screen"];

// Every name a view of each type can have, in source order.
const viewNames = (ast) => Object.fromEntries(VIEW_TYPES.map((type) => [type,
  [...new Set(rootsOf(ast).filter((r) => r.type === type && r.label !== null).map((r) => r.label))]]));

// Why a view cannot be drawn from this file, or null when it can.
function viewProblem(ast, view) {
  const count = rootsOf(ast).filter((r) => r.type === view.type && r.label === view.name).length;
  if (count === 1) return null;
  if (count > 1) return `${count} ${view.type}s are named "${view.name}", so it does not say which to draw`;
  const names = viewNames(ast)[view.type].map((name) => `"${name}"`);
  return `no ${view.type} named "${view.name}" in this file; `
    + (names.length ? `its ${view.type}s are ${names.join(", ")}` : `it has no named ${view.type}`);
}

// The part of the tree a view draws: a screen alone, or a flow with the file's
// screens, which its steps show.
function viewOf(ast, view) {
  const roots = rootsOf(ast);
  const chosen = roots.find((r) => r.type === view.type && r.label === view.name);
  if (view.type === "screen") return chosen;
  return { ...ast, type: "__root__", children: [...roots.filter((r) => r.type !== "flow"), chosen] };
}

module.exports = { VIEW_TYPES, viewNames, viewProblem, viewOf };
