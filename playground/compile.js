// What the playground page uses of src/: the CLI's stages in the CLI's order
// (src/cli.js, main), returning what the CLI would print and write rather than
// printing it, and the two vocabularies with the wording the reference gives
// them, for the Structure panel to describe the types a source uses. Also a
// flow's graph and its grid, read as the validator and the flow page read
// them, for the Graph panel to draw. scripts/build-playground.mjs bundles it
// with src/ for the browser.

const { parse } = require("../src/parser");
const { validate } = require("../src/validate");
const { render } = require("../src/renderer");
const { STOPS } = require("../src/components/theme.css");
const { registry, STATE_FLAGS } = require("../src/components/registry");
const { vocabulary } = require("../src/flow/vocabulary");
const { synopsis, propName, valueText, unwrittenText } = require("../src/schema-text");
const { isFlowFile, validateFlowFile, flowGraph } = require("../src/flow/validate");
const { renderFlowPage, placeNodes } = require("../src/flow/page");

// Returns { html, diagnostics, ast }, each diagnostic { line, message, warning }
// as the validator gives them. A syntax error becomes the one diagnostic, its
// message without the "Line N: " the parser puts in front, since the
// validator's messages carry no line either; an empty document has no line.
// html is null when any diagnostic is an error, as the CLI then writes nothing.
// ast is the parse, returned even when the validator finds errors, and null
// only when the source does not parse.
function compile(source, fidelity = "lofi") {
  if (!STOPS[fidelity])
    throw new Error(`fidelity stop "${fidelity}" is not one of: ${Object.keys(STOPS).join(", ")}`);

  let ast;
  try {
    ast = parse(source);
  } catch (e) {
    const message = e.line === undefined ? e.message : e.message.slice(`Line ${e.line}: `.length);
    return { html: null, diagnostics: [{ line: e.line, message, warning: false }], ast: null };
  }
  const flow = isFlowFile(ast);
  const diagnostics = flow ? validateFlowFile(ast) : validate(ast);
  if (diagnostics.some((d) => !d.warning)) return { html: null, diagnostics, ast };
  const html = flow ? renderFlowPage(ast, fidelity) : render(ast, fidelity);
  return { html, diagnostics, ast };
}

module.exports = {
  compile, registry, STATE_FLAGS, vocabulary, synopsis, propName, valueText, unwrittenText, flowGraph, placeNodes,
};
