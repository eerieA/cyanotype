// How the vocabulary's schemas read to an author: the synopsis of a type, and
// a prop's name, what it takes and what it is when unwritten. docs-gen prints
// them in the reference and the playground's Structure panel shows them, so
// both write a type the same way. The synopsis is code; the rest return
// markdown, code in backticks.

// The entry as an author writes it, in the notation the reference's Syntax
// section explains (src/docs-gen.js, SYNTAX). The synopsis alone says whether
// the entry takes a label and which children it takes, so nothing shown with
// it repeats either.
function synopsis(type, entry) {
  const label = { required: ' "<label>"', optional: ' ["<label>"]', none: "" }[entry.label];
  const props = Object.entries(entry.props).map(([key, schema]) => ` [${writtenProp(key, schema)}]`);
  const flags = (entry.flags ?? []).map((f) => ` [${f}]`);
  const children = entry.children === false ? "" : ` [{ ${writtenChildren(entry.children)} }]`;
  return `${type}${label}${props.join("")}${flags.join("")}${children}`;
}

function writtenChildren(children) {
  if (children === true) return "…";
  if (children === 1) return "one child";
  if (typeof children === "number") return `at most ${children} children`;
  return `${children.join(" | ")} …`;
}

function writtenProp(key, schema) {
  if (schema.type === "flag") return key;
  if (schema.enum) return `${key}:${schema.enum.join("|")}`;
  return `${key}:<${schema.type === "number" ? "number" : "text"}>`;
}

// As an author writes it: a flag is a bare word, anything else takes a value.
const propName = (key, schema) => (schema.type === "flag" ? `\`${key}\`` : `\`${key}:\``);

function valueText(schema) {
  if (schema.enum) return schema.enum.map((v) => `\`${v}\``).join(", ");
  return { flag: "flag", number: "number", string: "text" }[schema.type];
}

function unwrittenText(schema) {
  if (schema.type === "flag") return "off";
  if (schema.default !== undefined) return `\`${schema.default}\``;
  return schema.unset ?? "";
}

module.exports = { synopsis, propName, valueText, unwrittenText };
